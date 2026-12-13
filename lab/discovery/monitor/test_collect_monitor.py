import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import collect

AT = "2026-01-01T00:00:00Z"
END = "2026-01-01T00:01:00Z"


class MonitorTests(unittest.TestCase):
    def test_platform_queries_exclude_application_telemetry(self):
        response = {"tables": [{"name": "PrimaryResult", "rows": []}]}
        for assisted in (False, True):
            with self.subTest(assisted=assisted), patch.object(collect.sources, "az_rest", return_value=response) as request:
                records = list(collect.read("offline", collect.sources.instant(AT), collect.sources.instant(END), assisted))
                self.assertEqual({r["source"] for r in records}, set(collect.PLATFORM) | (set(collect.TRACES) if assisted else set()))
                self.assertTrue(all(r["payload"] == response for r in records))
                for call in request.call_args_list:
                    query = call.kwargs["body"]["query"]
                    self.assertIn("TimeGenerated <", query)
                    self.assertNotIn("Target", query)
                    self.assertNotIn("Properties", query)

    def test_a_failed_or_truncated_query_is_a_gap(self):
        for payload in ({"error": {"code": "PartialError", "message": "private"}}, {"tables": []},
                        {"tables": [{"name": "PrimaryResult", "rows": [[]]*10001}]}):
            with patch.object(collect.sources, "az_rest", return_value=payload):
                rows = list(collect.read("offline", collect.sources.instant(AT), collect.sources.instant(END), False))
                self.assertEqual(len(rows), 3)
                self.assertTrue(all(row["payload"].get("lost") == 0 for row in rows))
                self.assertNotIn("private", str(rows))

    def test_diagnostic_and_measurement_records_do_not_make_a_user_result(self):
        rows = [
            ("AzureDiagnostics", dict(Category="private", OperationName="private", ResultType="Success", DurationMs=0)),
            ("AzureActivity", dict(ActivityStatusValue="Failed", OperationId="private")),
            ("AzureMetrics", dict(MetricName="CpuPercentage", UnitName="Percent", TimeGrain="PT1M", Average=12.5, Count=2))]
        entries = []
        for seq, (table, values) in enumerate(rows):
            row = dict(TimeGenerated=AT, _ResourceId="private", _ItemId=str(seq), **values)
            data = {"tables": [{"name": "PrimaryResult", "columns": [{"name": n} for n in row], "rows": [list(row.values())]}]}
            entries.append(dict(v=1, source=table, capturedAt=END, payload=data))
        output = subprocess.run(["node", Path(collect.__file__).resolve().parent.parent / "convert.mjs"],
                                input="".join(json.dumps(r)+"\n" for r in entries), capture_output=True, text=True)
        self.assertEqual(output.returncode, 0, output.stderr)
        self.assertNotIn("private", output.stdout)
        values = [json.loads(line)["payload"]["values"] for line in output.stdout.splitlines()]
        self.assertEqual([v["kind"] for v in values if "kind" in v], ["Diagnostic", "Activity", "Measurement", "Measurement"])
        self.assertEqual([v["value"] for v in values if "value" in v], [0, 12.5, 2])
        self.assertFalse(any("userOutcome" in v for v in values))


if __name__ == "__main__":
    unittest.main()
