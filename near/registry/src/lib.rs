//! Port of `contracts/TemporalContainer.sol`.
//! The Base contract lets any caller store a container and does not recompute the hash.
//! This port recomputes the chained hash and stores only when the predecessor is the writer.
//! A job proof binds one container to one shop, one job, and the exact result text.

use near_sdk::store::LookupMap;
use near_sdk::{env, near, require, AccountId, BorshStorageKey, PanicOnDefault};

const MAX_CONTAINERS: u64 = 10_000;
const PHOTON_FACTOR_SCALED: u128 = 444_444_444;
const MIN_GAP_NS: u64 = 10_000_000_000;
const WINDOW_NS: u64 = 60_000_000_000;
const MAX_PER_WINDOW: u32 = 6;
const MIN_ROTATION_NS: u64 = 3_600_000_000_000;

#[near(serializers = [borsh])]
#[derive(BorshStorageKey)]
enum Prefix {
    Containers,
    Jobs,
    Rates,
    Proofs,
}

/// Short code for sun-gematria-tdf-v1. v1 containers do not carry this proof.
const SCORE_SPEC_SUN_GEMATRIA: u16 = 2;

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct SolarSnapshot {
    pub timestamp: u64,
    pub activity_level: String,
    pub xray_flux: String,
    pub kp_index: String,
    pub proton_flux: String,
    pub magnetometer: String,
    pub solar_tdf: String,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct ResonanceProfile {
    pub full_box_7d_composite: String,
    pub full_box_7d_verdict: String,
    pub wave_proximity: String,
    pub phase_alignment: String,
    pub calibrated_vortex: String,
    pub calibrated_sync: String,
    pub neural_proximity: String,
    pub neural_vortex: String,
    pub gematria_resonance: String,
    pub structural_resonance: String,
    pub verdict: String,
    pub confidence: String,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct SolarProofV2 {
    pub snapshot_hash: String,
    pub solar_reference_tdf: String,
    pub spectral_index: String,
    pub solar_gematria_resonance: String,
    pub fusion_sealed: String,
    pub score_spec: u16,
    pub proposal_tdf: String,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct MoralOverlay {
    pub trinitarium_moral_score: String,
    pub virtue_alignment: String,
    pub moral_safety: String,
    pub intent_alignment: String,
    pub trinitarium_gematria_fusion: String,
    pub moral_numerological_tension: String,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct TemporalContainer {
    pub container_id: String,
    pub timestamp: u64,
    pub proposal_hash: String,
    pub solar_snapshot: SolarSnapshot,
    pub resonance_profile: ResonanceProfile,
    pub moral_overlay: MoralOverlay,
    pub hammer_reason: String,
    pub previous_container_hash: String,
    pub container_hash: String,
    pub source: String,
    pub creator: AccountId,
    pub block_height: u64,
}

#[near(serializers = [borsh, json])]
#[derive(Clone)]
pub struct JobProof {
    pub container_id: String,
    pub container_hash: String,
    pub result_hash: String,
    pub verdict: String,
    pub creator: AccountId,
}

/// State of registry.0xrayai.near before the proofs map. Field order is the
/// deployed layout. `migrate` reads this once and appends an empty proofs map.
#[near(serializers = [borsh])]
struct RegistryBeforeProofs {
    writer: AccountId,
    rotator: AccountId,
    pending_writer: Option<AccountId>,
    pending_at: u64,
    latest_container_hash: String,
    count: u64,
    ids: Vec<String>,
    containers: LookupMap<String, TemporalContainer>,
    jobs: LookupMap<String, JobProof>,
    rates: LookupMap<String, (u64, u32, u64)>,
}

#[near(contract_state)]
#[derive(PanicOnDefault)]
pub struct TemporalContainerRegistry {
    writer: AccountId,
    rotator: AccountId,
    pending_writer: Option<AccountId>,
    pending_at: u64,
    latest_container_hash: String,
    count: u64,
    ids: Vec<String>,
    containers: LookupMap<String, TemporalContainer>,
    jobs: LookupMap<String, JobProof>,
    rates: LookupMap<String, (u64, u32, u64)>,
    proofs: LookupMap<String, SolarProofV2>,
}

#[near]
impl TemporalContainerRegistry {
    #[init]
    pub fn new(writer: AccountId, rotator: AccountId) -> Self {
        require!(writer != rotator, "rotator is the writer");
        Self {
            writer,
            rotator,
            pending_writer: None,
            pending_at: 0,
            latest_container_hash: zero_hash(),
            count: 0,
            ids: Vec::new(),
            containers: LookupMap::new(Prefix::Containers),
            jobs: LookupMap::new(Prefix::Jobs),
            rates: LookupMap::new(Prefix::Rates),
            proofs: LookupMap::new(Prefix::Proofs),
        }
    }

    /// One-shot load of the deployed rotation registry. The contract account calls this.
    #[private]
    #[init(ignore_state)]
    pub fn migrate() -> Self {
        let old: RegistryBeforeProofs = env::state_read().unwrap_or_else(|| env::panic_str("old state"));
        Self::from_deployed(old)
    }

    fn from_deployed(old: RegistryBeforeProofs) -> Self {
        Self {
            writer: old.writer,
            rotator: old.rotator,
            pending_writer: old.pending_writer,
            pending_at: old.pending_at,
            latest_container_hash: old.latest_container_hash,
            count: old.count,
            ids: old.ids,
            containers: old.containers,
            jobs: old.jobs,
            rates: old.rates,
            proofs: LookupMap::new(Prefix::Proofs),
        }
    }

    pub fn store_container(
        &mut self,
        container_id: String,
        timestamp: u64,
        proposal_hash: String,
        solar_snapshot: SolarSnapshot,
        resonance_profile: ResonanceProfile,
        moral_overlay: MoralOverlay,
        hammer_reason: String,
        container_hash: String,
        source: String,
    ) -> String {
        self.store(
            None,
            None,
            container_id,
            timestamp,
            proposal_hash,
            solar_snapshot,
            resonance_profile,
            moral_overlay,
            hammer_reason,
            container_hash,
            source,
        )
    }

    pub fn store_for_job(
        &mut self,
        mailbox: AccountId,
        job_id: u64,
        result: String,
        proposal: String,
        container_id: String,
        timestamp: u64,
        proposal_hash: String,
        solar_snapshot: SolarSnapshot,
        resonance_profile: ResonanceProfile,
        moral_overlay: MoralOverlay,
        hammer_reason: String,
        container_hash: String,
        source: String,
    ) -> String {
        require!(result.len() <= 280 && !result.is_empty(), "bad result");
        require!(hex_hash(proposal.as_bytes()) == normalize_hash(&proposal_hash), "proposal hash does not match");
        let verdict = resonance_profile.verdict.clone();
        let bare = container_hash.trim_start_matches("0x");
        let expected_result = format!("{proposal}\n\nDynamo {verdict}. Citation {bare}.");
        require!(result == expected_result, "result is not the judged proposal");
        let stored = self.store(
            Some((mailbox.clone(), job_id, result)),
            None,
            container_id,
            timestamp,
            proposal_hash,
            solar_snapshot,
            resonance_profile,
            moral_overlay,
            hammer_reason,
            container_hash,
            source,
        );
        let _ = stored;
        let proof = self.jobs.get(&job_key(&mailbox, job_id)).cloned();
        require!(proof.is_some(), "job proof missing");
        self.latest_container_hash.clone()
    }

    pub fn store_for_job_v2(
        &mut self,
        mailbox: AccountId,
        job_id: u64,
        result: String,
        proposal: String,
        container_id: String,
        timestamp: u64,
        proposal_hash: String,
        solar_snapshot: SolarSnapshot,
        resonance_profile: ResonanceProfile,
        moral_overlay: MoralOverlay,
        hammer_reason: String,
        container_hash: String,
        source: String,
        proof: SolarProofV2,
    ) -> String {
        require!(result.len() <= 280 && !result.is_empty(), "bad result");
        require!(hex_hash(proposal.as_bytes()) == normalize_hash(&proposal_hash), "proposal hash does not match");
        let verdict = resonance_profile.verdict.clone();
        let bare = container_hash.trim_start_matches("0x");
        let expected_result = format!("{proposal}\n\nDynamo {verdict}. Citation {bare}.");
        require!(result == expected_result, "result is not the judged proposal");
        let stored = self.store(
            Some((mailbox.clone(), job_id, result)),
            Some(proof),
            container_id,
            timestamp,
            proposal_hash,
            solar_snapshot,
            resonance_profile,
            moral_overlay,
            hammer_reason,
            container_hash,
            source,
        );
        let _ = stored;
        require!(self.jobs.get(&job_key(&mailbox, job_id)).is_some(), "job proof missing");
        self.latest_container_hash.clone()
    }

    pub fn get_container(&self, container_id: String) -> TemporalContainer {
        self.containers.get(&normalize_hash(&container_id)).cloned().unwrap_or_else(|| env::panic_str("container not found"))
    }

    pub fn get_previous_container(&self, container_id: String) -> String {
        self.get_container(container_id).previous_container_hash
    }

    pub fn verify_container(&self, container_id: String, expected_hash: String) -> bool {
        let row = self.get_container(container_id.clone());
        let expected = normalize_hash(&expected_hash);
        if let Some(proof) = self.proofs.get(&normalize_hash(&container_id)) {
            let photon = u256_word(PHOTON_FACTOR_SCALED.to_string());
            let recomputed = chained_hash_v2(
                &row.proposal_hash,
                row.timestamp,
                &row.resonance_profile.full_box_7d_composite,
                &row.resonance_profile.gematria_resonance,
                &row.moral_overlay.trinitarium_moral_score,
                &row.moral_overlay.trinitarium_gematria_fusion,
                &photon,
                &row.previous_container_hash,
                proof,
            );
            return recomputed == expected;
        }
        row.container_hash == expected
    }

    pub fn get_solar_proof_v2(&self, container_id: String) -> SolarProofV2 {
        self.proofs.get(&normalize_hash(&container_id)).cloned().unwrap_or_else(|| env::panic_str("proof not found"))
    }

    pub fn container_count(&self) -> u64 {
        self.count
    }

    pub fn container_exists(&self, container_id: String) -> bool {
        self.containers.contains_key(&normalize_hash(&container_id))
    }

    pub fn list_containers(&self, offset: u64, limit: u64) -> (Vec<String>, u64) {
        let total = self.ids.len() as u64;
        let cap = limit.min(50);
        if offset >= total {
            return (Vec::new(), total);
        }
        let end = (offset + cap).min(total);
        let ids = self.ids[offset as usize..end as usize].to_vec();
        (ids, total)
    }

    pub fn get_ancestors(&self, container_id: String, count: u64) -> Vec<String> {
        let previous = self.get_container(container_id).previous_container_hash;
        let mut out = Vec::new();
        let cap = count.min(20);
        for _ in 0..cap {
            out.push(previous.clone());
            if previous == zero_hash() {
                break;
            }
        }
        out
    }

    pub fn latest_container_hash(&self) -> String {
        self.latest_container_hash.clone()
    }

    pub fn get_job_proof(&self, mailbox: AccountId, job_id: u64) -> Option<JobProof> {
        self.jobs.get(&job_key(&mailbox, job_id)).cloned()
    }

    pub fn get_writer(&self) -> AccountId {
        self.writer.clone()
    }

    pub fn get_rotator(&self) -> AccountId {
        self.rotator.clone()
    }

    pub fn get_pending_rotation(&self) -> (Option<AccountId>, u64) {
        (self.pending_writer.clone(), self.pending_at)
    }

    /// Only the rotator can schedule. The writer cannot. Sooner than one hour panics.
    pub fn schedule_rotation(&mut self, new_writer: AccountId, execute_at: u64) {
        require!(env::predecessor_account_id() == self.rotator, "not the rotator");
        require!(new_writer != self.writer, "writer is unchanged");
        require!(new_writer != self.rotator, "rotator is the writer");
        let earliest = env::block_timestamp().saturating_add(MIN_ROTATION_NS);
        require!(execute_at >= earliest, "rotation is too soon");
        self.pending_writer = Some(new_writer);
        self.pending_at = execute_at;
    }

    /// Only the rotator can execute, and only at or after the scheduled time.
    pub fn execute_rotation(&mut self) {
        require!(env::predecessor_account_id() == self.rotator, "not the rotator");
        let Some(next) = self.pending_writer.clone() else {
            env::panic_str("no rotation");
        };
        require!(env::block_timestamp() >= self.pending_at, "rotation is early");
        self.writer = next;
        self.pending_writer = None;
        self.pending_at = 0;
    }

    pub fn store_container_v2(
        &mut self,
        container_id: String,
        timestamp: u64,
        proposal_hash: String,
        solar_snapshot: SolarSnapshot,
        resonance_profile: ResonanceProfile,
        moral_overlay: MoralOverlay,
        hammer_reason: String,
        container_hash: String,
        source: String,
        proof: SolarProofV2,
    ) -> String {
        self.store(
            None,
            Some(proof),
            container_id,
            timestamp,
            proposal_hash,
            solar_snapshot,
            resonance_profile,
            moral_overlay,
            hammer_reason,
            container_hash,
            source,
        )
    }

    fn store(
        &mut self,
        job: Option<(AccountId, u64, String)>,
        proof: Option<SolarProofV2>,
        container_id: String,
        timestamp: u64,
        proposal_hash: String,
        solar_snapshot: SolarSnapshot,
        resonance_profile: ResonanceProfile,
        moral_overlay: MoralOverlay,
        hammer_reason: String,
        container_hash: String,
        source: String,
    ) -> String {
        let creator = env::predecessor_account_id();
        require!(creator == self.writer, "not the writer");
        require!(valid_verdict(&resonance_profile.verdict), "bad verdict");
        require!(valid_verdict(&resonance_profile.full_box_7d_verdict), "bad verdict");
        require!(source == "human" || source == "agent" || source == "ambient", "bad source");
        require!(hammer_reason.len() <= 280, "bad hammer reason");
        let proposal_hash = normalize_hash(&proposal_hash);
        let container_hash = normalize_hash(&container_hash);
        let container_id = normalize_hash(&container_id);
        let expected_id = hex_hash(format!("{proposal_hash}{timestamp}").as_bytes());
        require!(container_id == expected_id, "container id does not match");
        let photon = u256_word(PHOTON_FACTOR_SCALED.to_string());
        let previous = self.containers.get(&container_id).map(|row| row.previous_container_hash.clone()).unwrap_or_else(|| self.latest_container_hash.clone());
        let expected_hash = match &proof {
            Some(row) => chained_hash_v2(
                &proposal_hash,
                timestamp,
                &resonance_profile.full_box_7d_composite,
                &resonance_profile.gematria_resonance,
                &moral_overlay.trinitarium_moral_score,
                &moral_overlay.trinitarium_gematria_fusion,
                &photon,
                &previous,
                row,
            ),
            None => chained_hash(
                &proposal_hash,
                timestamp,
                &resonance_profile.full_box_7d_composite,
                &resonance_profile.gematria_resonance,
                &moral_overlay.trinitarium_moral_score,
                &moral_overlay.trinitarium_gematria_fusion,
                &photon,
                &previous,
            ),
        };
        require!(container_hash == expected_hash, "container hash does not match");
        if let Some(existing) = self.containers.get(&container_id) {
            require!(existing.resonance_profile.verdict == resonance_profile.verdict, "verdict does not match");
        }
        let new_container = !self.containers.contains_key(&container_id);
        let new_job = job.as_ref().is_some_and(|(mailbox, job_id, _)| !self.jobs.contains_key(&job_key(mailbox, *job_id)));
        if new_container || new_job {
            self.charge(&creator);
        }
        if let Some(existing) = self.containers.get(&container_id) {
            require!(existing.container_hash == container_hash, "container exists");
        } else {
            require!(self.count < MAX_CONTAINERS, "container limit");
            let row = TemporalContainer {
                container_id: container_id.clone(),
                timestamp,
                proposal_hash,
                solar_snapshot,
                resonance_profile: resonance_profile.clone(),
                moral_overlay,
                hammer_reason,
                previous_container_hash: previous,
                container_hash: container_hash.clone(),
                source,
                creator: creator.clone(),
                block_height: env::block_height(),
            };
            self.containers.insert(container_id.clone(), row);
            self.ids.push(container_id.clone());
            self.count += 1;
            self.latest_container_hash = container_hash.clone();
            if let Some(row) = proof.clone() {
                self.proofs.insert(container_id.clone(), row);
            }
            env::log_str(&format!("container:stored|id={container_id}|verdict={}", resonance_profile.verdict));
        }
        if let Some((mailbox, job_id, result)) = job {
            let key = job_key(&mailbox, job_id);
            let result_hash = hex_hash(result.as_bytes());
            if let Some(existing) = self.jobs.get(&key) {
                require!(existing.result_hash == result_hash && existing.container_hash == container_hash, "job proof exists");
            } else {
                self.jobs.insert(key, JobProof {
                    container_id,
                    container_hash,
                    result_hash,
                    verdict: resonance_profile.verdict,
                    creator,
                });
            }
        }
        self.latest_container_hash.clone()
    }

    fn charge(&mut self, writer: &AccountId) {
        let now = env::block_timestamp();
        let key = writer.to_string();
        let mut rate = self.rates.get(&key).cloned().unwrap_or((now, 0, 0));
        if rate.2 > 0 {
            require!(now >= rate.2.saturating_add(MIN_GAP_NS), "rate limit");
        }
        if now >= rate.0.saturating_add(WINDOW_NS) {
            rate.0 = now;
            rate.1 = 0;
        }
        require!(rate.1 < MAX_PER_WINDOW, "rate limit");
        rate.1 += 1;
        rate.2 = now;
        self.rates.insert(key, rate);
    }
}

fn job_key(mailbox: &AccountId, job_id: u64) -> String {
    format!("{mailbox}:{job_id}")
}

fn zero_hash() -> String {
    format!("0x{}", "0".repeat(64))
}

fn valid_verdict(verdict: &str) -> bool {
    matches!(verdict, "PASS" | "NEEDS_REVISION" | "REJECT")
}

fn normalize_hash(value: &str) -> String {
    let hex = value.strip_prefix("0x").unwrap_or(value);
    require!(hex.len() == 64 && hex.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')), "bad hash");
    format!("0x{hex}")
}

fn hex_hash(bytes: &[u8]) -> String {
    format!("0x{}", env::sha256(bytes).iter().map(|b| format!("{b:02x}")).collect::<String>())
}

fn u256_word(decimal: String) -> [u8; 32] {
    let mut out = [0u8; 32];
    require!(!decimal.is_empty() && decimal.bytes().all(|b| b.is_ascii_digit()), "bad word");
    for byte in decimal.bytes() {
        let digit = (byte - b'0') as u16;
        let mut carry = digit;
        for slot in out.iter_mut().rev() {
            let value = (*slot as u16) * 10 + carry;
            *slot = (value & 0xff) as u8;
            carry = value >> 8;
        }
        require!(carry == 0, "word overflow");
    }
    out
}

fn chained_hash(
    proposal_hash: &str,
    timestamp: u64,
    resonance: &str,
    gematria: &str,
    moral: &str,
    fusion: &str,
    photon: &[u8; 32],
    previous: &str,
) -> String {
    let mut preimage = Vec::with_capacity(256);
    preimage.extend_from_slice(&hash_word(proposal_hash));
    preimage.extend_from_slice(&u256_word(timestamp.to_string()));
    preimage.extend_from_slice(&u256_word(resonance.to_string()));
    preimage.extend_from_slice(&u256_word(gematria.to_string()));
    preimage.extend_from_slice(&u256_word(moral.to_string()));
    preimage.extend_from_slice(&u256_word(fusion.to_string()));
    preimage.extend_from_slice(photon);
    preimage.extend_from_slice(&hash_word(previous));
    require!(preimage.len() == 256, "abi length");
    hex_hash(&preimage)
}

fn chained_hash_v2(
    proposal_hash: &str,
    timestamp: u64,
    resonance: &str,
    gematria: &str,
    moral: &str,
    fusion: &str,
    photon: &[u8; 32],
    previous: &str,
    proof: &SolarProofV2,
) -> String {
    require!(proof.score_spec == SCORE_SPEC_SUN_GEMATRIA, "bad score spec");
    let mut preimage = Vec::with_capacity(480);
    preimage.extend_from_slice(&hash_word(proposal_hash));
    preimage.extend_from_slice(&u256_word(timestamp.to_string()));
    preimage.extend_from_slice(&u256_word(resonance.to_string()));
    preimage.extend_from_slice(&u256_word(gematria.to_string()));
    preimage.extend_from_slice(&u256_word(moral.to_string()));
    preimage.extend_from_slice(&u256_word(fusion.to_string()));
    preimage.extend_from_slice(photon);
    preimage.extend_from_slice(&hash_word(previous));
    preimage.extend_from_slice(&hash_word(&proof.snapshot_hash));
    preimage.extend_from_slice(&u256_word(proof.solar_reference_tdf.clone()));
    preimage.extend_from_slice(&u256_word(proof.spectral_index.clone()));
    preimage.extend_from_slice(&u256_word(proof.solar_gematria_resonance.clone()));
    preimage.extend_from_slice(&u256_word(proof.fusion_sealed.clone()));
    preimage.extend_from_slice(&u256_word(proof.score_spec.to_string()));
    preimage.extend_from_slice(&u256_word(proof.proposal_tdf.clone()));
    require!(preimage.len() == 480, "abi length");
    hex_hash(&preimage)
}

fn hash_word(value: &str) -> [u8; 32] {
    let hex = normalize_hash(value);
    let raw = hex.trim_start_matches("0x");
    let mut out = [0u8; 32];
    for i in 0..32 {
        out[i] = u8::from_str_radix(&raw[i * 2..i * 2 + 2], 16).unwrap();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use near_sdk::test_utils::VMContextBuilder;
    use near_sdk::testing_env;

    fn id(name: &str) -> AccountId { name.parse().unwrap() }

    fn at(who: &str, now: u64) {
        testing_env!(VMContextBuilder::new().predecessor_account_id(id(who)).block_timestamp(now).build());
    }

    fn registry() -> TemporalContainerRegistry {
        at("writer.testnet", 1_000);
        TemporalContainerRegistry::new(id("writer.testnet"), id("rotator.testnet"))
    }

    fn solar() -> SolarSnapshot {
        SolarSnapshot {
            timestamp: 1_700_000_000,
            activity_level: "quiet".into(),
            xray_flux: "0".into(),
            kp_index: "0".into(),
            proton_flux: "0".into(),
            magnetometer: "0".into(),
            solar_tdf: "0".into(),
        }
    }

    fn resonance(verdict: &str) -> ResonanceProfile {
        ResonanceProfile {
            full_box_7d_composite: "500000000000000000".into(),
            full_box_7d_verdict: verdict.into(),
            wave_proximity: "0".into(),
            phase_alignment: "0".into(),
            calibrated_vortex: "0".into(),
            calibrated_sync: "0".into(),
            neural_proximity: "0".into(),
            neural_vortex: "0".into(),
            gematria_resonance: "250000000000000000".into(),
            structural_resonance: "0".into(),
            verdict: verdict.into(),
            confidence: "0".into(),
        }
    }

    fn moral() -> MoralOverlay {
        MoralOverlay {
            trinitarium_moral_score: "500000000000000000".into(),
            virtue_alignment: "0".into(),
            moral_safety: "0".into(),
            intent_alignment: "0".into(),
            trinitarium_gematria_fusion: "0".into(),
            moral_numerological_tension: "Mild".into(),
        }
    }

    const PROPOSAL: &str = "0x1c0546e4b16e5ee171281e0eee6b541f701b2676677f25500b41ec8164774c98";
    const EXPECTED: &str = "0x400a4bf672e328304816396d424b108468648a830be6caec0401d982adda29a8";

    fn store_reject(reg: &mut TemporalContainerRegistry) -> String {
        at("writer.testnet", 20_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        reg.store_container(
            container_id,
            1_700_000_000,
            PROPOSAL.into(),
            solar(),
            resonance("REJECT"),
            moral(),
            "hammer".into(),
            EXPECTED.into(),
            "agent".into(),
        )
    }

    #[test]
    fn the_chained_hash_matches_the_base_preimage() {
        let mut reg = registry();
        let latest = store_reject(&mut reg);
        assert_eq!(latest, EXPECTED);
        assert_eq!(reg.container_count(), 1);
        assert_eq!(reg.get_previous_container(hex_hash(format!("{PROPOSAL}1700000000").as_bytes())), zero_hash());
        assert!(reg.verify_container(hex_hash(format!("{PROPOSAL}1700000000").as_bytes()), EXPECTED.into()));
    }

    #[test]
    #[should_panic(expected = "not the writer")]
    fn a_stranger_cannot_store() {
        let mut reg = registry();
        at("stranger.testnet", 20_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        reg.store_container(container_id, 1_700_000_000, PROPOSAL.into(), solar(), resonance("REJECT"), moral(), "hammer".into(), EXPECTED.into(), "agent".into());
    }

    #[test]
    #[should_panic(expected = "container hash does not match")]
    fn a_forged_hash_is_rejected() {
        let mut reg = registry();
        at("writer.testnet", 20_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        reg.store_container(container_id, 1_700_000_000, PROPOSAL.into(), solar(), resonance("REJECT"), moral(), "hammer".into(), "0x1111111111111111111111111111111111111111111111111111111111111111".into(), "agent".into());
    }

    #[test]
    fn a_job_proof_binds_the_result_and_the_same_bytes_can_be_stored_again() {
        let mut reg = registry();
        at("writer.testnet", 20_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        let bare = EXPECTED.trim_start_matches("0x");
        let result = format!("Scout security report for expressjs/cors.\n\nDynamo REJECT. Citation {bare}.");
        let store = |reg: &mut TemporalContainerRegistry| {
            reg.store_for_job(
                id("shop.testnet"), 1, result.clone(), "Scout security report for expressjs/cors.".into(), container_id.clone(), 1_700_000_000,
                PROPOSAL.into(), solar(), resonance("REJECT"), moral(), "hammer".into(), EXPECTED.into(), "agent".into(),
            )
        };
        store(&mut reg);
        store(&mut reg);
        let proof = reg.get_job_proof(id("shop.testnet"), 1).unwrap();
        assert_eq!(proof.verdict, "REJECT");
        assert_eq!(proof.container_hash, EXPECTED);
        assert_eq!(proof.result_hash, hex_hash(result.as_bytes()));
        assert!(reg.get_job_proof(id("other.testnet"), 1).is_none());
    }

    #[test]
    #[should_panic(expected = "result is not the judged proposal")]
    fn a_spliced_result_is_rejected() {
        let mut reg = registry();
        at("writer.testnet", 20_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        let proposal = "Scout security report for expressjs/cors.";
        let bare = EXPECTED.trim_start_matches("0x");
        let spliced = format!("{proposal}\nextra\nDynamo REJECT. Citation {bare}.");
        reg.store_for_job(
            id("shop.testnet"), 1, spliced, proposal.into(), container_id, 1_700_000_000,
            PROPOSAL.into(), solar(), resonance("REJECT"), moral(), "hammer".into(), EXPECTED.into(), "agent".into(),
        );
    }

    #[test]
    #[should_panic(expected = "verdict does not match")]
    fn a_second_store_cannot_change_the_verdict() {
        let mut reg = registry();
        store_reject(&mut reg);
        at("writer.testnet", 40_000_000_000);
        let container_id = hex_hash(format!("{PROPOSAL}1700000000").as_bytes());
        let proposal = "Scout security report for expressjs/cors.";
        let bare = EXPECTED.trim_start_matches("0x");
        let result = format!("{proposal}\n\nDynamo PASS. Citation {bare}.");
        reg.store_for_job(
            id("shop.testnet"), 7, result, proposal.into(), container_id, 1_700_000_000,
            PROPOSAL.into(), solar(), resonance("PASS"), moral(), "hammer".into(), EXPECTED.into(), "agent".into(),
        );
    }

    #[test]
    fn a_v2_container_seals_the_sky_proof() {
        let mut reg = registry();
        let proof = SolarProofV2 {
            snapshot_hash: format!("0x{}", "22".repeat(32)),
            solar_reference_tdf: "5781044875275".into(),
            spectral_index: "2500000000000000000".into(),
            solar_gematria_resonance: "790000000000000000".into(),
            fusion_sealed: "420000000000000000".into(),
            score_spec: 2,
            proposal_tdf: "5781000000001".into(),
        };
        let proposal_hash = hex_hash(b"alpha");
        let photon = u256_word(PHOTON_FACTOR_SCALED.to_string());
        let hash = chained_hash_v2(
            &proposal_hash,
            1_700_000_000,
            "500000000000000000",
            "250000000000000000",
            "500000000000000000",
            "0",
            &photon,
            &zero_hash(),
            &proof,
        );
        let container_id = hex_hash(format!("{proposal_hash}1700000000").as_bytes());
        reg.store_container_v2(
            container_id.clone(),
            1_700_000_000,
            proposal_hash,
            solar(),
            resonance("PASS"),
            moral(),
            "hammer".into(),
            hash.clone(),
            "human".into(),
            proof,
        );
        assert!(reg.verify_container(container_id.clone(), hash));
        assert_eq!(reg.get_solar_proof_v2(container_id).proposal_tdf, "5781000000001");
    }

    #[test]
    fn the_second_container_links_to_the_first_hash() {
        let mut reg = registry();
        store_reject(&mut reg);
        at("writer.testnet", 40_000_000_000);
        let proposal = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        let container_id = hex_hash(format!("{proposal}1700000001").as_bytes());
        let profile = ResonanceProfile { full_box_7d_composite: "0".into(), gematria_resonance: "0".into(), ..resonance("PASS") };
        let overlay = MoralOverlay { trinitarium_moral_score: "0".into(), trinitarium_gematria_fusion: "0".into(), ..moral() };
        let photon = u256_word(PHOTON_FACTOR_SCALED.to_string());
        let hash = chained_hash(proposal, 1_700_000_001, "0", "0", "0", "0", &photon, EXPECTED);
        reg.store_container(container_id.clone(), 1_700_000_001, proposal.into(), solar(), profile, overlay, String::new(), hash.clone(), "human".into());
        assert_eq!(reg.get_previous_container(container_id), EXPECTED);
        assert_eq!(reg.latest_container_hash(), hash);
        assert_eq!(reg.container_count(), 2);
    }

    #[test]
    fn migrate_keeps_the_rotation_registry() {
        at("writer.testnet", 1_000);
        let old = RegistryBeforeProofs {
            writer: id("writer.testnet"),
            rotator: id("rotator.testnet"),
            pending_writer: None,
            pending_at: 0,
            latest_container_hash: EXPECTED.into(),
            count: 6,
            ids: vec![EXPECTED.into()],
            containers: LookupMap::new(Prefix::Containers),
            jobs: LookupMap::new(Prefix::Jobs),
            rates: LookupMap::new(Prefix::Rates),
        };
        let reg = TemporalContainerRegistry::from_deployed(old);
        assert_eq!(reg.get_writer(), id("writer.testnet"));
        assert_eq!(reg.get_rotator(), id("rotator.testnet"));
        assert_eq!(reg.container_count(), 6);
        assert_eq!(reg.latest_container_hash(), EXPECTED);
        assert_eq!(reg.get_pending_rotation().1, 0);
    }
}
