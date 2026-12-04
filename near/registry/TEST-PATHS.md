# Registry test paths

## Contract

| Path | Where |
| --- | --- |
| Chained hash matches the Base abi preimage | `the_chained_hash_matches_the_base_preimage` |
| Stranger cannot store | `a_stranger_cannot_store` |
| Forged hash is rejected | `a_forged_hash_is_rejected` |
| Job proof binds the result, and the same bytes can be stored again | `a_job_proof_binds_the_result_and_the_same_bytes_can_be_stored_again` |
| A spliced result is rejected | `a_spliced_result_is_rejected` |
| A second store cannot change the verdict | `a_second_store_cannot_change_the_verdict` |
| The next container links to the previous hash | `the_second_container_links_to_the_first_hash` |

## Inbox

| Path | Where |
| --- | --- |
| A matching proof is accepted | `a_matching_receipt_is_accepted` |
| A `0x` prefix on the stored hash still matches | same test |
| A copied line with a different hash is rejected | `a_copied_line_with_a_different_hash_is_rejected` |
| Another writer is rejected | `another_writer_is_rejected` |

## Host

| Path | Where |
| --- | --- |
| Cron bearer is required and fails closed | `receipt-run.test.ts` |
| The listener posts the report and does not send a citation | `receipt-run.test.ts` |
| A failed scan does not call Dynamo | `receipt-run.test.ts` |

## Live

| Path | What has to happen |
| --- | --- |
| Consumer to agent | The buyer opens, funds, and binds `expressjs/cors` on the shop inbox |
| Agent to agent | The Scout listener calls Railway Dynamo, which stores the container, and the inbox reads that proof |
| Bad result | A claimed job rejects a result whose hash does not match the proof |
| Pay | The buyer accepts, the foundry withdraws, and the escrow ends at 0 |
