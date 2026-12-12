#r "Sattle.Core.dll"
#r "Sattle.Language.dll"
#r "Sattle.Runtime.dll"
#r "Sattle.Reference.dll"
#r "Sattle.Differential.dll"
open System.Collections.Immutable
open Sattle.Core
open Sattle.Reference
open Sattle.Differential
open System.IO
let load name transform = Directory.GetFiles("worlds/"+name) |> Array.map(fun p -> Sattle.Language.SourceFile(Path.GetFileName p,transform(File.ReadAllText p))) |> EngineRun.Load
open Sattle.Runtime
let w = load "group-count" (fun s -> s.Replace("""{"id": "a", "verb": "rows", "source": "a"}""","""{"id": "a", "verb": "rows", "source": "a"}, {"id": "forward", "verb":"project", "columns":{"k":{"ref":"k"},"g":{"ref":"g"}}}""").Replace("""{"from": "a", "to": "agg_1"}""","""{"from": "a", "to": "forward"}, {"from":"forward","to":"agg_1"}"""))
let opts = EngineOptions(TraceGraphs=System.Collections.Generic.HashSet<string>([|"master"|]))
let inspect () =
    use e = new Engine(w, Seq.head w.Spaces.Keys, opts)
    let pair k g = RowInput("a",ImmutableSortedDictionary.Empty.Add("k",Value.Text(k)).Add("g",Value.Text(g)).Add("n",Value.Integer(1I)).Add("t",Value.Instant(1L)),1L)
    let p = pair "a\u001ftb" "c"
    let q = pair "a" "b\u001ftc"
    EngineRun.Ingest(e,ImmutableArray.Create(p,q),1L)
    if e.Master.State.EntityCount <> 2 then failwith "group count changed"
    let traces = e.Traced.["master"]
    let struct (weight,cells) = traces.["forward_1"].Values |> Seq.exactlyOne
    if weight <> 2L || (unbox<string> cells.[0]) <> "a" || traces.["agg_1_1"].Count <> 2 then failwith "trace changed"
    printfn "master = %s" (e.Master.State.Encode())
    for entry in e.Traced.["master"] do
        printfn "op = %s, rows = %A" entry.Key (entry.Value.Values |> Seq.toArray)
inspect()
