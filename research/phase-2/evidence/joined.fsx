#r "Sattle.Core.dll"
#r "Sattle.Language.dll"
#r "Sattle.Runtime.dll"
#r "Sattle.Reference.dll"
#r "Sattle.Differential.dll"
open System.IO
open System.Collections.Immutable
open Sattle.Core
open Sattle.Reference
open Sattle.Differential
let catalog = Directory.GetFiles("worlds/lateness-per-input") |> Array.map(fun p -> Sattle.Language.SourceFile(Path.GetFileName p,File.ReadAllText p)) |> EngineRun.Load
let time s = 1_800_000_000_000_000_000L + s * 1_000_000_000L
let row src n s w = RowInput(src,ImmutableSortedDictionary.Empty.Add("k",Value.Text("k")).Add("g",Value.Text("g")).Add("n",Value.Integer(int64 n)).Add("d",Value.Decimal(1m)).Add("t",Value.Instant(time s)),w) :> Input
let adv s = AdvanceInput(time s) :> Input
let a = row "a" 1 0L 1L
let b weight = row "b" 2 120L weight
let run (inputs: Input[]) shouldRemain =
    let actual = EngineRun.Final(catalog,inputs,Chunking.OneByOne)
    let reference = ReferenceEvaluator.Evaluate(catalog,Seq.head catalog.Spaces.Keys,inputs)
    let lines (x:SpaceFacts) = x.Graphs.["master"].Lines() |> Seq.toArray
    let observed = lines actual
    if observed <> lines reference then failwith "engine and reference diverged"
    if shouldRemain then
        if observed.Length <> 3 ||
           not(observed |> Array.exists(fun l -> l.EndsWith("prop:pairs 1800000000000000000 = 1"))) ||
           not(observed |> Array.exists(fun l -> l.EndsWith("prop:total 1800000000000000000 = 3"))) then failwithf "missing pair %A" observed
    elif observed.Length <> 0 then failwithf "unexpected pair %A" observed
// Full rebuild from surviving signed rows at a common final clock, without a frozen prior window.
run [|adv 0L;a;adv 361L|] false
run [|adv 0L;a;adv 120L;b 1L;adv 361L|] true
for t in [299L;300L;360L] do
    if not (120L <= t && t <= 120L + 240L) then failwith "outside port lateness"
    run [|adv 0L;a;adv t;b 1L;adv 361L|] (t < 300L)
    run [|adv 0L;a;adv 120L;b 1L;adv t;b -1L;adv 361L|] (t >= 300L)
    printfn "B at %ds, both evaluators. Insert leaves %d pair. Withdrawal leaves %d pair." t (if t < 300L then 1 else 0) (if t < 300L then 0 else 1)
let shared =
    Directory.GetFiles("worlds/lateness-per-input")
    |> Array.map(fun p ->
        let changed = File.ReadAllText(p).Replace(""""inputs": {"a": "a", "b": "b"}""",""""inputs": {"a": "a", "b": "a"}""")
        Sattle.Language.SourceFile(Path.GetFileName p,changed))
    |> EngineRun.Load
let selfJoin = [|adv 0L;a;adv 61L|]
let actual = EngineRun.Final(shared,selfJoin,Chunking.OneByOne)
let expected = ReferenceEvaluator.Evaluate(shared,Seq.head shared.Spaces.Keys,selfJoin)
let lines (x:SpaceFacts) = x.Graphs.["master"].Lines() |> Seq.toArray
if (lines actual).Length <> 0 || (lines expected).Length <> 3 ||
   not(lines expected |> Array.exists(fun l -> l.EndsWith("prop:pairs 1800000000000000000 = 1"))) ||
   not(lines expected |> Array.exists(fun l -> l.EndsWith("prop:total 1800000000000000000 = 2"))) then failwith "shared-source behavior changed"
printfn "Shared source bound to two row ports. Engine empty, reference 1 pair, total 2."
