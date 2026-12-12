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
let files = Directory.GetFiles("worlds/group-count") |> Array.map(fun p -> Sattle.Language.SourceFile(Path.GetFileName p,File.ReadAllText p))
let world = World("probe","Group",files,Array.empty<SourceSpec>,0.)
let row (a:string) (b:string) = RowInput("a",ImmutableSortedDictionary.Empty.Add("k",Value.Text(a)).Add("g",Value.Text(b)).Add("n",Value.Integer(1I)).Add("t",Value.Instant(1L)),1L) :> Input
let log=[|row "a\u001ft:b" "c";row "a" "b\u001ft:c"|]
printfn "%O" (Differential.FirstMismatch(world, log, 0, false))
