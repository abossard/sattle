"""Apply finite entity/relationship edits without using a Sattle library."""
import json
import sys
from pathlib import Path


def keyed(extent):
    return {(kind, x["id"]["value"]): x
            for kind, name in (("entity", "entities"), ("relationship", "relationships"))
            for x in extent[name]}


def apply(folder):
    result = {}
    patches = edits = 0
    for path in sorted(folder.glob("*.patches.ndjson")):
        name = path.name.split(".")[0]
        def snapshot(suffix):
            return json.loads((folder / (name + suffix)).read_text(encoding="utf8"))
        initial = snapshot(".snapshot.json")
        end = snapshot(".final.snapshot.json")
        actual = keyed(initial["extent"])
        version = initial["descriptor"]["version"]
        for line in path.read_text(encoding="utf8").splitlines():
            patch = json.loads(line)
            assert patch["from"] == version and version["graph"]["value"] == name
            assert int(patch["to"]["revision"]["value"]) == int(version["revision"]["value"]) + 1
            for edit in patch["edits"]:
                k = edit["kind"], edit["id"]["value"]
                assert actual.get(k) == edit["before"]
                if edit["after"] is None:
                    del actual[k]
                else:
                    actual[k] = edit["after"]
                edits += 1
            version = patch["to"]
            patches += 1
        assert version == end["descriptor"]["version"]
        assert actual == keyed(end["extent"])
        result[name] = actual
    print(len(result), "graphs", patches, "patches", edits, "edits")
    assert len(result) == 6
    return result


if __name__ == "__main__":
    assert not sys.flags.optimize and len(sys.argv) > 1
    first = apply(Path(sys.argv[1]))
    for other in sys.argv[2:]:
        assert first == apply(Path(other))
