# Independent Phase 2 audit

12 December 2026 · [Candidate 2e2fbe6](https://github.com/abossard/sattle/commit/2e2fbe61eb4bf0a10e74988dcd55ca46b7c1523f) · [Reviewed evidence after corrections](https://github.com/abossard/sattle/commit/81a3f90da77d55fee398487004f7cfa939f37f14)

**Disposition.** The research is ready for user review. The tested implementation fails several proposed contracts. Passing the observation tests means the results below can be reproduced, including those failures. Decisions about product behavior remain open.

## Who challenged what

The coordinator assigned four bounded investigations in two batches, covering collection and identity, core mathematics, runtime and reference independence, and publication and lineage. Two new reviewers then worked independently from the committed record without the investigators' conversations. They used scratch exports, checked the sources and challenged the reported answers. The coordinator reran the checks, verified objections and integrated corrections.

| Reviewer | Independent checks and result |
| --- | --- |
| Formal and runtime audit | Reproduced finite model checks, generated schedules, historical witnesses, patch, join and trace probes. Traced the first stale operator. Found the policy withdrawal and same-key conflict cases. Requested three mathematical qualifications. Rechecked 81a3f90 statically. No material blocker, with a final clarification separating the 361-second port rejection from the three admissible withdrawals. |
| Collection and delivery audit | Replayed the two releases and adversarial variants, host recovery and Canvas source tests. Found a fixed-cut cursor collision and independently verified the extended 24 collector replays and 122 Canvas checks including that collision. Qualified the legacy marker and timestamp examples. |
| MAI Code 2 | Separate read-only static review. Supported the port and window distinction, conditional typing failure and narrow oracle result. Challenged proof of admission, actual adapter corrections and live-host deduplication. The limited export could not establish commit identity or the missing historical patch. |
| Rubber Duck | Independent built-in review invoked from a separate MAI Code 2 session. Confirmed the UID scope, mixed-cut risk, mock producer loss and wrong-prefix limitation. Challenged attribution of the export, conflict display types, host duplicate filtering and client truncation. Suggested a real-transport integration check. |

GitHub Copilot CLI 1.0.126-2 ran two fresh `--model mai-code-2` prompt sessions with `--no-custom-instructions --disable-builtin-mcps --sync-session=off`, read access and shell and writes denied. The second requested the built-in Rubber Duck task. Separate usage files confirmed a direct `mai-code-2` review and agent `rubber-duck` using `gpt-6-luna` in the second session. Both received only a limited export of public Git content. They did not execute the fixtures. No raw session logs, private capture, credentials or local working changes were supplied as research material.

## Dispositions

| Objection | Resolution |
| --- | --- |
| Ambiguous policy ties, overall proof scope and checkpoint quantifiers | [Revised model](model.md) separates the creator and tuple steps from core merge, limits the incremental argument and includes invalid continuations. [Controls](evidence/contracts.py) now test ties at the latest eligible policy start, a duplicate, recovery and Boolean alternatives. The earlier tuple maximum worked only on the unique-start inputs. |
| The late counter could indicate rejection before the join | Accepted the evidence gap. A proposed zero total count at 300 would be wrong. [Operator traces](runtime.md#a-window-keyed-by-one-side-of-a-join) give one late update at both 300 and 361. Only at 361 is B still present at the port. [Policy removal](runtime.md#withdrawing-a-policy-after-a-window-leaves-memory) independently exposes history dependence at the cutoff. |
| The signed-row test bypasses correction admission, and ordinary replay bypasses the host filter | Added [two real entry-point probes](runtime.md#adapter-and-host-challenges-from-the-external-review). The adapter's old and new values share a chunk but the port can drop only the withdrawal. At equal capture time a repeated outer key can bypass the adapter conflict check. Both paths reproduced with two chunk sizes. The mixed Text/Integer Any proposal failed checking in the tested program. Keep the broader encoding question open. |
| A complete explanation may cross cuts, skip a tied source or stop at the cap | All three reproduced separately. [The second and third controls](publication.md#a-second-failure-without-concurrent-change) leave 500 of 501 and 10,000 of 10,001. Require one cut, a cursor distinguishing every source and explicit truncation. Fake transport isolates client behavior. Actual socket or browser integration remains unverified. |
| Replacement reliability, loss-free delivery or verification of a seal could be overstated | Added [scoped and precision controls](replacement.md#counterexamples-beyond-replacement). A tied or truncated order can change attribution. The producer loss is conditional on a mock refusal. [Wrong-prefix injection](publication.md#restart-retention-and-reconnect) limits the strength of verification even with equal metadata. No evidence that an ordinary store supplied such a seal. |
| The reviewers' export has no Git metadata | Confirmed and resolved independently. The product baseline is 69ddfcd, the research candidate is 2e2fbe6. All **558** reviewed files matched the corresponding GitHub clone blobs byte for byte and the path set matched the selection below. A second export compared equal. The [historical fixture](../phase-0/evidence/witnesses.patch) exists in Git and ran separately. |

## Recheck the review boundary

From a fresh full clone, the following Bash selection reproduces the limited review directory. The SHA-256 over the sorted checksum lines was `029ad7a3adf8fdbcaed8c242806a22dbb5519830390c0d5dbe1d9bcb1730cd9f`. This identifies the material made available. It does not imply that either model read every file.

```sh
set -euo pipefail
d=$(mktemp -d)
git archive 2e2fbe6 PLAN.md CHARTER.md research/phase-2 \
  research/phase-1/{follow-up,time,pairs,claims}.md research/phase-0/{science,runtime}.md \
  paper/core lab/collector lab/capture/lib engine/src engine/tutorial engine/PROTOCOL.md \
  engine/tests/Sattle.Reference engine/tests/Sattle.Differential docs/gkql-conformance.md \
  canvas/src/source canvas/tests/fixtures | tar -xf - -C "$d"
(cd -P "$d" && find . -type f | sed 's,^./,,' | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256)
```

## Coordinator verification from GitHub

Cloned `https://github.com/abossard/sattle` with `git clone --branch main --single-branch` at 2e2fbe6. Checked the clean tree and [reproduction commands](README.md#reproduce-by-question), then used `git fetch origin main` and `git merge --ff-only origin/main` in that isolated clone for each integrated recheck. The changes at e4d1ee2 and e25c8b0 address the two fresh audits. 81a3f90 adds the last external challenges. The final evidence directory at 81a3f90 has Git tree `6049f53a91bbb546d74755751ec39a995bd1357d`.

| GitHub checkout | Checks actually run |
| --- | --- |
| 2e2fbe6 | Five Phase 1 scripts, mathematical controls, 20 replacement and initial 12 collector replays, producer, five new runtime tests, two historical probes, F# challenges, host and 121 Canvas tests. The separate regression selection passed 40 fast host/identity, 123 differential and 35 restart/resume tests. Python collector discovery passed 50 of 51 with one optional private fixture skipped. |
| e25c8b0 | Rechecked 35,280 prefixes, 1,008 support-only changes, 729 policy pairs and tied-policy cases. All 20 replacement and **24** additional collector replays, producer, runtime including duplicate controls, both historical tests, join trace, policy, algebra, trace, group-count comparison, host and 122 Canvas tests passed. |
| 81a3f90 | Reran all **eight** new runtime tests, both historical tests and the F# probes. Reran host and **123** Canvas tests, now including the cap. Prior collector, mathematical and regression inputs unchanged. No totals pooled across iterations. |

The coordinator checked the changed Markdown's local paths, heading anchors and source line ranges, `git diff --check 69ddfcd..HEAD`, the change list and GitHub heads. Recheck the handoff with `git log -1 --format=%H -- STATUS.md` and compare that revision to GitHub main or its history. The only intended paths are PLAN.md, STATUS.md, EVIDENCE.md, DECISIONS.md and research/phase-2. No live Azure, emulator, real broker, deployment, repository moves, article rewrite, product fixes, performance evaluation or subsequent phase.
