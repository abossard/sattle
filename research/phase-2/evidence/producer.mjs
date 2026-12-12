// No SDK, child process or network. The client declines one event even in an empty batch.
import assert from "node:assert/strict";
import { sink } from "../../../lab/capture/lib/sink.mjs";

const delivered = [];
const client = {
  async createBatch() {
    return { count: 0, items: [], tryAdd(e) {
      if (e.body.length > 2) return false;
      this.count++;
      this.items.push(e.seq);
      return true;
    } };
  },
  async sendBatch(batch) { delivered.push(...batch.items); }
};
for (const oversized of [false, true]) {
  delivered.length = 0;
  const output = sink(client, "0", {maxBytes: 1024, marker: () => "!!"});
  for (const [seq, body] of ["1", oversized ? "123" : "12", "2"].entries()) {
    output.add({seq, body, at: "2026-01-01T00:00:00Z"});
  }
  await output.flush();
  console.log(delivered, output.stats());
  assert.deepEqual(delivered, oversized ? [0, 2] : [0, 1, 2]);
  assert.deepEqual(output.stats(), {sent: delivered.length, queued: 0, queuedMB: 0, dropped: 0});
}
