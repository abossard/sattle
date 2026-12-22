# Full AKS Store as an independent test case

12 December 2026 · [Research index](../README.md)

**This evidence is only for the evaluator.** It comes from an inspection of the source code, the public data of the image registry and a local test of the decoder. We did not deploy the application, and we did not call an Azure resource. This page makes no claim about the measured behavior of the service.

## Two pins for one candidate

The [upstream guide](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/README.md#L66-L77) identifies [aks-store-all-in-one.yaml](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-all-in-one.yaml) as the full Kubernetes application. Keep its bytes unchanged. The optional AI service is absent. The [quickstart](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-quickstart.yaml) omits the queue consumer. [Service Bus and Cosmos DB](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/docs/azd.md#L3) are separate options. Results for those variants cannot be pooled.

| Object | Verified binding |
| --- | --- |
| Full manifest at commit `1d61b202d1e6dc9a78389c15e4bb9d529e5499d3` | Blob `6aaa507eb17d77aba296911a4405624ee3266003`, SHA-256 `c290390edb7e26396a498dd5cbcf7ace94115fe4be813cd80f4fda69d6cbcfee`. Seven Deployments tagged 2.2.0, two StatefulSets (RabbitMQ 4.3.2-management-alpine and DocumentDB local pg17-0.112.0), BusyBox 1.37.0 init container. |
| Application source at release 2.2.0, commit `fca8fe76b1763e1375f739d345f38c102bb39b96` | `src` tree `97a669eaa6e3a34661aa5251e61d602ebbc1e2f0`. The release commit's **own** YAML still selects 2.1.0. The two manifests differ only at seven image tags. Several dependency locks differ. The [workflow](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/.github/workflows/release-container-images.yaml#L60-L95) builds before updating manifests. |
| [Ten public image identities](sample-images.json) | SHA-256 of the file `7d5bf8da1b7c8f929645945128b6c8c26fd78703720e5a75266315f182d8ee6c` (see check below). The [metadata reader](sample-images.py) checked each index and Linux/amd64 manifest digest and seven BuildKit provenance blobs. All seven bind the platform digest to a reported release source, revision and build directory. No signatures were checked. No layer execution or verification of build integrity. |

Recheck in a disposable directory with Bash. The first command assumes this evidence directory. Registry availability, rate limits and tag drift can prevent reproduction. Preserve the original observations. For reuse of these pins, choose a clean Linux/amd64 target, re-resolve tags before deployment and verify actual running image identities including restarts and cached images against the frozen digests. A mismatch invalidates the run.

```sh
e="$PWD"
d=$(mktemp -d)
git clone --no-checkout https://github.com/Azure-Samples/aks-store-demo.git "$d/upstream"
cd "$d/upstream"
m=1d61b202d1e6dc9a78389c15e4bb9d529e5499d3
s=fca8fe76b1763e1375f739d345f38c102bb39b96
git rev-parse '2.2.0^{commit}' "${s}:src" "${m}:aks-store-all-in-one.yaml"
git show "${m}:aks-store-all-in-one.yaml" | shasum -a 256
git diff "$s" "$m" -- aks-store-all-in-one.yaml
git diff --exit-code "$s" "$m" -- 'src/makeline-service/*.go' 'src/order-service/plugins/*.js' 'src/order-service/routes/*.js' 'src/virtual-*/src/*.rs' 'src/product-service/src/' 'src/store-*/src/views/' 'src/store-*/nginx.conf'
git show "${m}:aks-store-all-in-one.yaml" | awk '$1=="image:" {print $2}' | sort > "$d/manifest"
python3 -B "$e/sample-images.py" > "$d/now.json" && cmp "$d/now.json" "$e/sample-images.json"
jq -r '.[].image | sub("^docker.io/library/";"")' "$e/sample-images.json" | sort > "$d/registry"
cmp "$d/manifest" "$d/registry"
shasum -a 256 "$e/sample-images.json"
```

## What can actually count as an outcome?

| Stage | Code path at the release source | Implication for independent labels |
| --- | --- | --- |
| User submission | [Browser](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/src/views/ShoppingCartView.vue#L117-L146) makes a random numeric customer string and posts through [front proxy](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/nginx.conf#L23-L40). Any OK response clears the cart and raises a success dialog. [Virtual customer](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/virtual-customer/src/main.rs#L43-L102) independently posts directly to the service. | Capture the dialog and network response on the external browser's clock. Keep the direct and proxied routes distinct. The virtual customer's elapsed time runs from process startup. |
| Broker acceptance | [Order route](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/order-service/routes/root.js#L4-L13) awaits send before setting 201. With the manifest's RabbitMQ credentials, [publisher](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/order-service/plugins/messagequeue.js#L88-L139) requires ACCEPTED. Other configurations include early return. | A genuine 201 on this exact path supports publisher acceptance under the source, configuration and client assumptions. A timeout can follow a successful send. Neither determines insertion. Keep [AMQP 1.0](https://www.rabbitmq.com/docs/4.3/amqp) publish and consumer outcomes separate. |
| Receive and insert | [Makeline](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/main.go#L32-L52) starts a background [receiver](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/consumer.go#L149-L202). It tries to reject a decoding failure, release on insertion failure and acknowledge after inserting. The reject and release error results are ignored. [Decoder](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/orderqueue.go#L10-L26) replaces the order ID and sets Pending. [Storage](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/mongodb.go#L217-L260) inserts and separately updates by order ID. | Stopping makeline interrupts consumption and its HTTP API. Stopping only the virtual worker leaves consumption possible. An insert can outlive a failed acknowledgement. A redelivery may create a second document with a different ID. |
| Status change | [Fetch](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/main.go#L99-L117) reads pending documents. [Worker](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/virtual-worker/src/main.rs#L124-L162) PUTs Processing (1) and logs a processed order for any returned HTTP response, ignoring status. [Go](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/orders.go#L10-L16) defines Complete as 2. The [admin view](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-admin/src/views/OrderDetailView.vue#L9-L16) labels nonzero values Completed and [also sets 1](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-admin/src/views/OrderDetailView.vue#L92-L121) before the request resolves. | Report raw persisted 0, 1, 2, observed UI text and actor attribution separately. There is no demonstrated path to 2 via those two writers. A log, response, changed status or disappearance from a pending list cannot alone identify the actor or establish fulfillment. |
| Readiness | [Makeline health](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/main.go#L55-L88) tests a database initialization flag. Order and both [admin](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-admin/nginx.conf#L26-L44) and front health routes can return OK without testing the order chain. [Product health](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/product-service/src/routes/health.rs#L5-L8) is separate from [seeded data and optional AI](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/product-service/src/app.rs#L18-L65). [Manifest](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-all-in-one.yaml#L510-L604) gives both simulated clients process checks and nominal rates of 100 per hour. | Test browsing, checkout, insertion and status independently. Use the missing AI backend as a configured destination with no corresponding deployment. Preserve attempted calls separately. At 100/hour the [worker](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/virtual-worker/src/main.rs#L12-L48) sleeps 36 s per batch. A nominal rate does not count actual attempts. |

## A reproducible collision

Two fresh customers can receive the same order ID. Under independent uniform draws, the chance of at least one collision among 373 draws is `1 − ∏(1 − i/100000)` for i from 0 to 372, about 50.07%. Even without that model, 100,001 successful decodes force a repeated ID. [FindOne and UpdateMany](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/mongodb.go#L200-L260) use that ID alone. The code checks no minimum matched count. With two matching rows a single status update can change both. This last implication assumes usual database semantics and no external uniqueness constraint.

The following local test called the unmodified release decoder using Go 1.27.5 on darwin/arm64. It printed `different customers can share an order ID`. It cannot measure a deployed collision rate or database behavior. Continue from the upstream checkout above.

```sh
for file in orders.go orderqueue.go
do
  git show "${s}:src/makeline-service/$file" > "$d/$file"
done
cd "$d"
cat > check.go <<'GO'
package main

import "fmt"

func main() {
    seen := map[string]bool{}
    for i := 0; i <= 100000; i++ {
        customer := fmt.Sprintf("trial-%d", i)
        body := fmt.Sprintf(`{"customerId":"%s","items":[{"productId":1,"quantity":2,"price":1}]}`, customer)
        o, err := unmarshalOrderFromQueue([]byte(body))
        if err != nil || o.CustomerID != customer || o.Status != Pending {
            panic("unexpected decoding")
        }
        if seen[o.OrderID] {
            fmt.Println("different customers can share an order ID")
            return
        }
        seen[o.OrderID] = true
    }
    panic("no collision")
}
GO
go run orders.go orderqueue.go check.go
```

## Two risks for the future test

A [fresh mount](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/src/App.vue#L15-L29) with an empty store fetches products. A [detail click](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/src/views/ProductDetailView.vue#L37-L47) can use local data without touching the delayed service. [Cart state](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/src/stores/index.ts#L14-L43) persists. The [product cards](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/store-front/src/components/ProductCard.vue#L1-L16) render names and prices. The response carries the IDs. Verify [seed data](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/product-service/src/models.rs#L130) independently in a clean context. The [order service](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-all-in-one.yaml#L231-L242) is ClusterIP only.

The [manifest](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/aks-store-all-in-one.yaml#L274-L290) uses TLS to DocumentDB and limits makeline to 5 millicores and 20 MiB. Do not assume passive plaintext transaction visibility or enough spare capacity for the scheduled load. [The receive loop](https://github.com/Azure-Samples/aks-store-demo/blob/fca8fe76b1763e1375f739d345f38c102bb39b96/src/makeline-service/consumer.go#L168-L180) calls cancel before checking the child context error. A receive error with a healthy parent can follow the continue path even for a connection fault. Reconnection and processing recovery have to be observed independently. Whether this stalls the actual client is open.

## Guard the evaluator

* For separately controlled API requests, put a unique opaque string in the existing string customer field. Keep the real browser's unaltered random value for UI trials. Withhold both and all payloads and logs containing them. Match the customer, canonical item list and run to all database rows and document keys via isolated read-only evidence. Check token reuse, duplicates, unintended cross-updates and storage resets. An unambiguous duplicate is a quality failure. An ambiguous match, incomplete read or lost history leaves the affected label missing. Bracket visibility between observations. An exact commit instant and per-delivery effect require stronger evidence.
* Never reuse the [integration test's queue read](https://github.com/Azure-Samples/aks-store-demo/blob/1d61b202d1e6dc9a78389c15e4bb9d529e5499d3/src/order-service/test/integration/rabbitmq.test.cjs#L45-L76) as a passive oracle. Its [ack mode removes messages](https://www.rabbitmq.com/docs/http-api-reference). [RabbitMQ tracing](https://www.rabbitmq.com/docs/firehose) adds work and exposes bodies. Publish and delivery events alone omit settlement and database effects. Those two documentation pages describe 4.4 at review. Validate the actual 4.3.2 behavior in an authorized separate calibration before any reliance.
* Keep both LoadBalancer endpoints isolated and use only simulated data. The sample includes public demo credentials, relaxed certificate checks and no declared persistent volume claims for its two StatefulSets. If the environment cannot contain it unchanged, flag the candidate as blocked. Source, manifest, image names, role labels, test routes, timings and independent witnesses belong exclusively to the evaluator.
