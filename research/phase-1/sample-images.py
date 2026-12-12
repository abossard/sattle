"""Read only public registry metadata for the ten fixed AKS Store image tags."""
import hashlib
import json
import urllib.request

APP = "ghcr.io/azure-samples/aks-store-demo/"
REV = "fca8fe76b1763e1375f739d345f38c102bb39b96"
IMAGES = [APP + name + ":2.2.0" for name in (
    "makeline-service", "order-service", "product-service", "store-admin",
    "store-front", "virtual-customer", "virtual-worker",
)] + [
    "ghcr.io/documentdb/documentdb/documentdb-local:pg17-0.112.0",
    "docker.io/library/rabbitmq:4.3.2-management-alpine",
    "docker.io/library/busybox:1.37.0",
]


def single(items):
    item, = items
    return item


def check(image):
    registry, rest = image.split("/", 1)
    name, tag = rest.rsplit(":", 1)
    if registry == "ghcr.io":
        endpoint = "https://ghcr.io/token?service=ghcr.io"
    else:
        endpoint = "https://auth.docker.io/token?service=registry.docker.io"
        registry = "registry-1.docker.io"
    with urllib.request.urlopen(endpoint + "&scope=repository:" + name + ":pull", timeout=30) as response:
        token = json.load(response)["token"]

    def metadata(ref, kind="manifests"):
        request = urllib.request.Request(f"https://{registry}/v2/{name}/{kind}/{ref}")
        request.add_unredirected_header("Authorization", "Bearer " + token)
        request.add_header("Accept", "application/vnd.oci.image.index.v1+json, "
                           "application/vnd.oci.image.manifest.v1+json, "
                           "application/vnd.docker.distribution.manifest.list.v2+json, "
                           "application/vnd.docker.distribution.manifest.v2+json")
        with urllib.request.urlopen(request, timeout=30) as response:
            data = response.read()
            digest = "sha256:" + hashlib.sha256(data).hexdigest()
            expected = response.headers["Docker-Content-Digest"] if ref == tag else ref
            if expected != digest:
                raise ValueError(f"Digest mismatch for {image} {ref}")
            return digest, json.loads(data)

    index, listing = metadata(tag)
    entries = listing["manifests"]
    platform = single(m["digest"] for m in entries if m["platform"]["os"] == "linux"
                      and m["platform"]["architecture"] == "amd64")
    metadata(platform)
    result = {"image": image, "index": index, "linux_amd64": platform}
    if image.startswith(APP):
        attestation = single(m["digest"] for m in entries if
                             m.get("annotations", {}).get("vnd.docker.reference.digest") == platform)
        _, envelope = metadata(attestation)
        provenance = single(m["digest"] for m in envelope["layers"] if
                            m["annotations"]["in-toto.io/predicate-type"] == "https://slsa.dev/provenance/v1")
        _, report = metadata(provenance, "blobs")
        subjects = {"sha256:" + s["digest"]["sha256"] for s in report["subject"]}
        vcs = report["predicate"]["runDetails"]["metadata"]["buildkit_metadata"]["vcs"]
        if (subjects != {platform} or vcs["revision"] != REV or
                vcs["source"] != "https://github.com/Azure-Samples/aks-store-demo" or
                vcs["localdir:context"] != "src/" + name.split("/")[-1]):
            raise ValueError(f"Build metadata mismatch for {image}")
        result.update(provenance=provenance, revision=vcs["revision"])
    return result


if __name__ == "__main__":
    print(json.dumps([check(image) for image in IMAGES], indent=2))
