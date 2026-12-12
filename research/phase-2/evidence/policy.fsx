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
let catalog = Directory.GetFiles("worlds/fold-over-a-windowed-summarize") |> Array.map(fun p -> Sattle.Language.SourceFile(Path.GetFileName p,File.ReadAllText p)) |> EngineRun.Load
let time s = 1_800_000_000_000_000_000L + s * 1_000_000_000L
let row src n s w = RowInput(src,ImmutableSortedDictionary.Empty.Add("k",Value.Text("k")).Add("g",Value.Text("g")).Add("n",Value.Integer(int64 n)).Add("d",Value.Decimal(1m)).Add("t",Value.Instant(time s)),w) :> Input
let adv s = AdvanceInput(time s) :> Input
let a = row "a" 1 0L 1L
let policy sign = row "b" 1 0L sign
let hit2 = row "a" 1 1L 1L
let obs active (inputs: Input[]) =
    let actual = EngineRun.Final(catalog,inputs,Chunking.OneByOne)
    let expected = ReferenceEvaluator.Evaluate(catalog,Seq.head catalog.Spaces.Keys,inputs)
    let lines (x:SpaceFacts) = x.Graphs.["master"].Lines() |> Seq.toArray
    if lines actual <> lines expected then failwith "reference mismatch"
    let facts = lines actual
    if actual.Frontier <> System.Nullable(time 241L) then failwith "different comparison clock"
    if active then
        if facts.Length <> 2 ||
           not (facts |> Array.exists (fun x -> x.Contains("entity:Signal ") && x.Contains("prop:state=t:on"))) ||
           not (facts |> Array.exists (fun x -> x.Contains("entity:Transition ") && x.Contains("prop:to=t:on"))) then
            failwithf "expected an active signal and transition, got %A" facts
    elif facts.Length <> 0 then failwithf "expected no facts, got %A" facts
    printfn "%A -- %A" actual.Frontier facts

// No policy in the surviving collection, so no active key in a from-scratch fold.
obs false [|adv 0L; a; adv 1L; hit2; adv 241L|]
// Withdrawal before vs immediately after the window closes and leaves the look-back.
obs false [|adv 0L; a; policy 1L; adv 1L; hit2; adv 239L; policy -1L; adv 240L; adv 241L|]
obs true  [|adv 0L; a; policy 1L; adv 1L; hit2; adv 239L; adv 240L; policy -1L; adv 241L|]
