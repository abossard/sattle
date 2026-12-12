#r "Sattle.Core.dll"
open Sattle.Core
let old = Rel("r0","src","dst","Edge",Props.Empty)
let fresh = Rel("r1","src","dst","Edge",Props.Empty)
let g = Graph()
if not (isNull(g.Apply([|Edit.Create(old)|]))) then failwith "base rejected"
let p = Patch("G",1L,2L,[|Edit.Create(fresh)|])
let q = Patch("G",2L,3L,[|Edit.Remove(old)|])
let result = p.Then(q).ApplyTo(g)
printfn "guard = %A, sequential blocked = %b, composed = %s" (g.Check(p.Edits)) (isNull(p.ApplyTo(g))) (result.Encode())
if not (isNull(p.ApplyTo(g))) || isNull(result) then failwith "unexpected result"
let d = Delta()
let f = Fact(old.Key,fresh)
d.Add(f,1L)
let m = Delta.Materialize(Graph(),d)
let t = Delta.ToPatch(d,Graph(),"G",0L,1L)
printfn "inconsistent key %A, materialized = %s, patch empty = %b" f.Key (m.Encode()) (t.IsEmpty)
let w = Delta()
w.Add(Fact(old.Key,old),System.Int64.MaxValue)
w.Add(Fact(old.Key,old),1L)
printfn "%s" (w.Encode())
if isNull(m.Get(fresh.Key)) || not t.IsEmpty then failwith "mismatched-key behavior changed"
if w.Weights.[Fact(old.Key,old)] <> System.Int64.MinValue then failwith "overflow behavior changed"
// The opposite order is legal, and checks the same endpoint.
let removeFirst = Patch("G",1L,2L,[|Edit.Remove(old)|])
let addSecond = Patch("G",2L,3L,[|Edit.Create(fresh)|])
let valid = addSecond.ApplyTo(removeFirst.ApplyTo(g))
if valid.Encode() <> result.Encode() then failwith "validated chain failed"
