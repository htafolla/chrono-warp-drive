//! One receipt per shop and job. The predecessor must be a writer.
//! The rotator can replace a writer only after the delay. The rotator cannot store.
//! The contract hashes the result. It does not re-run the judgement.

use near_sdk::store::LookupMap;
use near_sdk::{env, near, require, AccountId, BorshStorageKey, PanicOnDefault};

const MAX_RESULT: usize = 280;
const MAX_PROPOSAL: usize = 700;
const MAX_RESONANCE: usize = 80;
const MAX_EVALUATED_AT: usize = 40;
const MIN_DELAY_NS: u64 = 3_600_000_000_000;
const MAX_WRITERS: usize = 3;

#[near(serializers = [borsh])]
#[derive(BorshStorageKey)]
enum Prefix {
    Receipts,
    Rates,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct ReceiptRow {
    pub writer: AccountId,
    pub result_hash: String,
    pub verdict: String,
    pub citation: String,
    pub proposal_hash: String,
    pub stored_at: u64,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct Rotation {
    pub add: AccountId,
    pub remove: Option<AccountId>,
    pub eta: u64,
    pub scheduled_at: u64,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
struct Rate {
    window_start: u64,
    count: u32,
    last_at: u64,
}

#[near(serializers = [json])]
pub struct Config {
    pub writers: Vec<AccountId>,
    pub rotator: AccountId,
    pub delay_ns: u64,
    pub min_gap_ns: u64,
    pub window_ns: u64,
    pub max_per_window: u32,
    pub pending: Option<Rotation>,
}

#[near(contract_state)]
#[derive(PanicOnDefault)]
pub struct DynamoReceipt {
    writers: Vec<AccountId>,
    rotator: AccountId,
    delay_ns: u64,
    min_gap_ns: u64,
    window_ns: u64,
    max_per_window: u32,
    pending: Option<Rotation>,
    receipts: LookupMap<String, ReceiptRow>,
    rates: LookupMap<String, Rate>,
}

#[near]
impl DynamoReceipt {
    #[init]
    pub fn new(
        writers: Vec<AccountId>,
        rotator: AccountId,
        delay_ns: u64,
        min_gap_ns: u64,
        window_ns: u64,
        max_per_window: u32,
    ) -> Self {
        require!(delay_ns >= MIN_DELAY_NS, "delay is too short");
        require!(min_gap_ns > 0, "gap is required");
        require!(window_ns >= min_gap_ns, "window is too short");
        require!(max_per_window > 0, "window cap is required");
        require!(!writers.is_empty() && writers.len() <= MAX_WRITERS, "writer count");
        let mut seen = Vec::new();
        for writer in &writers {
            require!(writer != &rotator, "rotator cannot write");
            require!(!seen.contains(writer), "duplicate writer");
            seen.push(writer.clone());
        }
        Self {
            writers,
            rotator,
            delay_ns,
            min_gap_ns,
            window_ns,
            max_per_window,
            pending: None,
            receipts: LookupMap::new(Prefix::Receipts),
            rates: LookupMap::new(Prefix::Rates),
        }
    }

    pub fn store(
        &mut self,
        mailbox: AccountId,
        job_id: u64,
        result: String,
        verdict: String,
        resonance_json: String,
        evaluated_at: String,
        proposal: String,
        citation: String,
    ) {
        let writer = env::predecessor_account_id();
        require!(self.writers.contains(&writer), "not a writer");
        require!(mailbox != writer && mailbox != self.rotator, "bad mailbox");
        require!(!result.is_empty() && result.len() <= MAX_RESULT, "bad result");
        require!(valid_verdict(&verdict), "bad verdict");
        require!(valid_citation(&citation), "bad citation");
        require!(
            resonance_json.len() <= MAX_RESONANCE && !resonance_json.is_empty(),
            "bad resonance"
        );
        require!(
            evaluated_at.len() <= MAX_EVALUATED_AT && !evaluated_at.is_empty(),
            "bad evaluated_at"
        );
        require!(!proposal.is_empty() && proposal.len() <= MAX_PROPOSAL, "bad proposal");
        let expected = citation_hex(&verdict, &resonance_json, &evaluated_at, &proposal);
        require!(expected == citation, "citation does not match");
        let line = format!("Dynamo {verdict}. Citation {citation}.");
        let expected_result = format!("{proposal}\n\n{line}");
        require!(result == expected_result, "result is not the judged proposal");
        require!(result.len() <= MAX_RESULT, "bad result");
        let key = row_key(&mailbox, job_id);
        let result_hash = hex_sha(result.as_bytes());
        if let Some(existing) = self.receipts.get(&key) {
            require!(
                existing.result_hash == result_hash
                    && existing.verdict == verdict
                    && existing.citation == citation,
                "receipt exists"
            );
            return;
        }
        self.charge(&writer);
        let row = ReceiptRow {
            writer: writer.clone(),
            result_hash,
            verdict,
            citation,
            proposal_hash: hex_sha(proposal.as_bytes()),
            stored_at: env::block_timestamp(),
        };
        env::log_str(&format!(
            "receipt:stored|mailbox={mailbox}|job={job_id}|verdict={}",
            row.verdict
        ));
        self.receipts.insert(key, row);
    }

    pub fn schedule_writer(&mut self, add: AccountId, remove: Option<AccountId>, eta: u64) {
        require!(env::predecessor_account_id() == self.rotator, "only the rotator schedules");
        require!(self.pending.is_none(), "rotation is pending");
        let now = env::block_timestamp();
        require!(eta >= now.saturating_add(self.delay_ns), "delay has not been met");
        require!(add != self.rotator, "rotator cannot write");
        require!(!self.writers.contains(&add), "writer already active");
        if let Some(drop) = &remove {
            require!(self.writers.contains(drop), "writer is not active");
        }
        let next_len = self.writers.len() + 1 - usize::from(remove.is_some());
        require!(next_len >= 1 && next_len <= MAX_WRITERS, "writer count");
        self.pending = Some(Rotation {
            add,
            remove,
            eta,
            scheduled_at: now,
        });
    }

    pub fn cancel_rotation(&mut self) {
        require!(env::predecessor_account_id() == self.rotator, "only the rotator cancels");
        require!(self.pending.is_some(), "no rotation is pending");
        self.pending = None;
    }

    pub fn execute_rotation(&mut self) {
        require!(env::predecessor_account_id() == self.rotator, "only the rotator executes");
        let pending = self.pending.clone().expect("no rotation is pending");
        let now = env::block_timestamp();
        require!(now >= pending.eta, "rotation is early");
        require!(
            pending.eta >= pending.scheduled_at.saturating_add(self.delay_ns),
            "delay has not been met"
        );
        if let Some(drop) = &pending.remove {
            let before = self.writers.len();
            self.writers.retain(|writer| writer != drop);
            require!(self.writers.len() + 1 == before, "writer is not active");
        }
        require!(!self.writers.contains(&pending.add), "writer already active");
        self.writers.push(pending.add);
        require!(self.writers.len() <= MAX_WRITERS, "writer count");
        self.pending = None;
    }

    pub fn get_receipt(&self, mailbox: AccountId, job_id: u64) -> Option<ReceiptRow> {
        self.receipts.get(&row_key(&mailbox, job_id)).cloned()
    }

    pub fn get_config(&self) -> Config {
        Config {
            writers: self.writers.clone(),
            rotator: self.rotator.clone(),
            delay_ns: self.delay_ns,
            min_gap_ns: self.min_gap_ns,
            window_ns: self.window_ns,
            max_per_window: self.max_per_window,
            pending: self.pending.clone(),
        }
    }

    fn charge(&mut self, writer: &AccountId) {
        let now = env::block_timestamp();
        let key = writer.to_string();
        let mut rate = self.rates.get(&key).cloned().unwrap_or(Rate {
            window_start: now,
            count: 0,
            last_at: 0,
        });
        if rate.last_at > 0 {
            require!(now >= rate.last_at.saturating_add(self.min_gap_ns), "rate limit");
        }
        if now >= rate.window_start.saturating_add(self.window_ns) {
            rate.window_start = now;
            rate.count = 0;
        }
        require!(rate.count < self.max_per_window, "rate limit");
        rate.count += 1;
        rate.last_at = now;
        self.rates.insert(key, rate);
    }
}

fn row_key(mailbox: &AccountId, job_id: u64) -> String {
    format!("{mailbox}:{job_id}")
}

fn valid_verdict(verdict: &str) -> bool {
    !verdict.is_empty()
        && verdict.len() <= 32
        && verdict.bytes().all(|byte| byte.is_ascii_uppercase() || byte == b'_')
}

fn valid_citation(citation: &str) -> bool {
    citation.len() == 64
        && citation.bytes().any(|byte| byte != b'0')
        && citation.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

fn citation_hex(verdict: &str, resonance_json: &str, evaluated_at: &str, proposal: &str) -> String {
    let canonical = format!(
        "dynamo|govern_with_solar|{verdict}|{resonance_json}|{evaluated_at}|{proposal}"
    );
    hex_sha(canonical.as_bytes())
}

fn hex_sha(bytes: &[u8]) -> String {
    env::sha256(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use near_sdk::test_utils::VMContextBuilder;
    use near_sdk::testing_env;

    fn id(name: &str) -> AccountId {
        name.parse().unwrap()
    }

    fn at(predecessor: &str, now: u64) {
        let context = VMContextBuilder::new()
            .predecessor_account_id(id(predecessor))
            .block_timestamp(now)
            .build();
        testing_env!(context);
    }

    fn contract(now: u64) -> DynamoReceipt {
        at("rotator.testnet", now);
        DynamoReceipt::new(
            vec![id("writer.testnet"), id("standby.testnet")],
            id("rotator.testnet"),
            MIN_DELAY_NS,
            2_000_000_000,
            600_000_000_000,
            30,
        )
    }

    fn judged(verdict: &str) -> (String, String, String, String, String) {
        let resonance = "0.5".to_string();
        let at_time = "2026-12-04T00:00:00.000Z".to_string();
        let proposal = "Scout security report for expressjs/cors. Mostly clean.".to_string();
        let citation = citation_hex(verdict, &resonance, &at_time, &proposal);
        let result = format!("{proposal}\n\nDynamo {verdict}. Citation {citation}.");
        (result, resonance, at_time, proposal, citation)
    }

    fn store_as(contract: &mut DynamoReceipt, who: &str, mailbox: &str, job: u64, now: u64, verdict: &str) {
        at(who, now);
        let (result, resonance, evaluated_at, proposal, citation) = judged(verdict);
        contract.store(
            id(mailbox),
            job,
            result,
            verdict.to_string(),
            resonance,
            evaluated_at,
            proposal,
            citation,
        );
    }

    #[test]
    fn writer_stores_a_reject_and_the_hash_matches() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        let row = contract.get_receipt(id("shop.testnet"), 1).expect("row");
        let (result, _, _, proposal, citation) = judged("REJECT");
        assert_eq!(row.writer, id("writer.testnet"));
        assert_eq!(row.verdict, "REJECT");
        assert_eq!(row.citation, citation);
        assert_eq!(row.result_hash, hex_sha(result.as_bytes()));
        assert_eq!(row.proposal_hash, hex_sha(proposal.as_bytes()));
    }

    #[test]
    fn standby_can_store_for_a_different_job() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "standby.testnet", "shop.testnet", 2, 10_000_000_000, "PASS");
        assert_eq!(contract.get_receipt(id("shop.testnet"), 2).unwrap().verdict, "PASS");
    }

    #[test]
    #[should_panic(expected = "not a writer")]
    fn a_stranger_cannot_store() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "stranger.testnet", "shop.testnet", 1, 10_000_000_000, "PASS");
    }

    #[test]
    #[should_panic(expected = "not a writer")]
    fn the_rotator_cannot_store() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "rotator.testnet", "shop.testnet", 1, 10_000_000_000, "PASS");
    }

    #[test]
    #[should_panic(expected = "receipt exists")]
    fn the_same_job_cannot_be_stored_twice() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 12_000_000_000, "PASS");
    }

    #[test]
    fn the_same_job_id_on_another_mailbox_is_a_different_receipt() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        store_as(&mut contract, "writer.testnet", "other.testnet", 1, 12_000_000_000, "PASS");
        assert_eq!(contract.get_receipt(id("shop.testnet"), 1).unwrap().verdict, "REJECT");
        assert_eq!(contract.get_receipt(id("other.testnet"), 1).unwrap().verdict, "PASS");
    }

    #[test]
    #[should_panic(expected = "citation does not match")]
    fn a_citation_that_does_not_match_the_fields_is_rejected() {
        let mut contract = contract(10_000_000_000);
        at("writer.testnet", 10_000_000_000);
        let (result, resonance, evaluated_at, proposal, citation) = judged("PASS");
        let forged = if citation.starts_with('b') {
            format!("a{}", &citation[1..])
        } else {
            format!("b{}", &citation[1..])
        };
        contract.store(
            id("shop.testnet"),
            1,
            result,
            "PASS".to_string(),
            resonance,
            evaluated_at,
            proposal,
            forged,
        );
    }

    #[test]
    #[should_panic(expected = "result is not the judged proposal")]
    fn a_pass_line_on_a_reject_verdict_is_rejected() {
        let mut contract = contract(10_000_000_000);
        at("writer.testnet", 10_000_000_000);
        let (_, resonance, evaluated_at, proposal, _) = judged("REJECT");
        let citation = citation_hex("REJECT", &resonance, &evaluated_at, &proposal);
        let result = format!("{proposal}\n\nDynamo PASS. Citation {citation}.");
        contract.store(
            id("shop.testnet"),
            1,
            result,
            "REJECT".to_string(),
            resonance,
            evaluated_at,
            proposal,
            citation,
        );
    }

    #[test]
    #[should_panic(expected = "only the rotator schedules")]
    fn a_writer_cannot_schedule() {
        let mut contract = contract(10_000_000_000);
        at("writer.testnet", 10_000_000_000);
        contract.schedule_writer(id("next.testnet"), None, 10_000_000_000 + MIN_DELAY_NS);
    }

    #[test]
    #[should_panic(expected = "delay has not been met")]
    fn a_rotation_inside_the_delay_is_rejected() {
        let mut contract = contract(1_000);
        at("rotator.testnet", 1_000);
        contract.schedule_writer(id("next.testnet"), None, MIN_DELAY_NS);
    }

    #[test]
    #[should_panic(expected = "rotation is early")]
    fn execute_before_eta_is_rejected() {
        let mut contract = contract(1_000);
        at("rotator.testnet", 1_000);
        let eta = 1_000 + MIN_DELAY_NS;
        contract.schedule_writer(id("next.testnet"), Some(id("standby.testnet")), eta);
        at("rotator.testnet", eta - 1);
        contract.execute_rotation();
    }

    #[test]
    fn execute_after_the_delay_swaps_the_writer() {
        let mut contract = contract(1_000);
        at("rotator.testnet", 1_000);
        let eta = 1_000 + MIN_DELAY_NS;
        contract.schedule_writer(id("next.testnet"), Some(id("standby.testnet")), eta);
        at("rotator.testnet", eta);
        contract.execute_rotation();
        let writers = contract.get_config().writers;
        assert!(writers.contains(&id("next.testnet")));
        assert!(!writers.contains(&id("standby.testnet")));
        assert!(writers.contains(&id("writer.testnet")));
        store_as(&mut contract, "next.testnet", "shop.testnet", 4, eta, "NEEDS_REVISION");
    }

    #[test]
    fn cancel_clears_a_pending_rotation() {
        let mut contract = contract(1_000);
        at("rotator.testnet", 1_000);
        contract.schedule_writer(id("next.testnet"), None, 1_000 + MIN_DELAY_NS);
        contract.cancel_rotation();
        assert!(contract.get_config().pending.is_none());
    }

    #[test]
    #[should_panic(expected = "rate limit")]
    fn a_second_store_inside_the_gap_is_rejected() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        store_as(&mut contract, "writer.testnet", "shop.testnet", 2, 11_000_000_000, "PASS");
    }

    #[test]
    #[should_panic(expected = "delay is too short")]
    fn the_delay_cannot_be_under_one_hour() {
        at("rotator.testnet", 0);
        let _contract = DynamoReceipt::new(
            vec![id("writer.testnet")],
            id("rotator.testnet"),
            MIN_DELAY_NS - 1,
            1,
            1,
            1,
        );
    }

    #[test]
    fn the_same_bytes_can_be_stored_again() {
        let mut contract = contract(10_000_000_000);
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        store_as(&mut contract, "writer.testnet", "shop.testnet", 1, 10_000_000_000, "REJECT");
        assert_eq!(contract.get_receipt(id("shop.testnet"), 1).unwrap().verdict, "REJECT");
    }

    #[test]
    #[should_panic(expected = "bad result")]
    fn a_result_over_280_bytes_is_rejected() {
        let mut contract = contract(10_000_000_000);
        at("writer.testnet", 10_000_000_000);
        let resonance = "0.5".to_string();
        let evaluated_at = "2026-12-04T00:00:00.000Z".to_string();
        let proposal = "p".repeat(200);
        let citation = citation_hex("PASS", &resonance, &evaluated_at, &proposal);
        let result = format!("{proposal}\n\nDynamo PASS. Citation {citation}.");
        contract.store(
            id("shop.testnet"),
            1,
            result,
            "PASS".to_string(),
            resonance,
            evaluated_at,
            proposal,
            citation,
        );
    }
}
