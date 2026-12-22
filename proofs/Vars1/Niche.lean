/-!
  Vars1.Niche — Constructive Formalization of Viability Manifold `𝒱` Invariants
  Target axioms: ONLY `propext` and `Quot.sound` (0 `sorry`, NO `Classical.choice`).

  Theorems:
    1. `silence_monotone`       — adding a silent gap or open finding never elevates reliance
    2. `steward_cannot_elevate` — any pr/owner or human steward transition satisfies `rely s' ≤ rely s`
    3. `pact_bounded_loss`      — under `escrow ≤ E` and fold confinement, `E' ≥ E - escrow`
    4. `fork_drops_grants`      — Thesis 2 (Manifesto): forking a spore yields a fresh key with empty grants/pacts
-/

namespace Vars1.Niche

/-- Constructive Reliance Lattice `L` (strict partial/linear order, NOT a scalar score):
    ⊥ = DO_NOT_RELY ≺ WAITING ≺ NOT_DONE ≺ SUPERSEDED ≺ RELY_ON_RECORDS ≺ RELY = ⊤ -/
inductive Verdict where
  | doNotRely
  | waiting
  | notDone
  | superseded
  | relyOnRecords
  | rely
  deriving DecidableEq, Repr

def Verdict.rank : Verdict → Nat
  | .doNotRely     => 0
  | .waiting       => 1
  | .notDone       => 2
  | .superseded    => 3
  | .relyOnRecords => 4
  | .rely          => 5

def Verdict.le (a b : Verdict) : Prop := a.rank ≤ b.rank

instance : LE Verdict where
  le := Verdict.le

def Verdict.meet (a b : Verdict) : Verdict :=
  if a.rank ≤ b.rank then a else b

theorem Verdict.rank_meet_le_left (a b : Verdict) : (Verdict.meet a b).rank ≤ a.rank := by
  unfold Verdict.meet
  split
  · exact Nat.le_refl a.rank
  · rename_i h
    exact Nat.le_of_lt (Nat.gt_of_not_le h)

theorem Verdict.rank_meet_le_right (a b : Verdict) : (Verdict.meet a b).rank ≤ b.rank := by
  unfold Verdict.meet
  split
  · rename_i h
    exact h
  · exact Nat.le_refl b.rank

/-- Minimal state of an artifact node in the trust DAG `G`. -/
structure NodeState where
  baseVerdict  : Verdict
  silentGaps   : Nat
  openFindings : Nat
  families     : Nat
  replayed     : Bool
  deriving DecidableEq, Repr

/-- Deterministic reliance verdict obeying Silence = Loss and Warrant 3 fail-closed gate
    (`--min-provenance replayed --min-families 2`). -/
def rely (n : NodeState) : Verdict :=
  if n.openFindings > 0 then
    .doNotRely
  else if n.silentGaps > 0 then
    Verdict.meet n.baseVerdict .waiting
  else if !n.replayed || n.families < 2 then
    Verdict.meet n.baseVerdict .relyOnRecords
  else
    n.baseVerdict

/-- Helper: adding a silent gap or open finding to a node. -/
def addSilentGap (n : NodeState) : NodeState :=
  { n with silentGaps := n.silentGaps + 1 }

def addOpenFinding (n : NodeState) : NodeState :=
  { n with openFindings := n.openFindings + 1 }

/-- Theorem 1 (`silence_monotone`):
    Adding an element to `silent_gaps` guarantees `rely (addSilentGap n) ≤ rely n`. -/
theorem silence_monotone_gap (n : NodeState) : rely (addSilentGap n) ≤ rely n := by
  show (rely (addSilentGap n)).rank ≤ (rely n).rank
  unfold rely addSilentGap
  simp only [Nat.succ_pos, ite_true]
  by_cases hf : n.openFindings > 0
  · simp [hf]
  · simp only [hf, ite_false]
    by_cases hg : n.silentGaps > 0
    · simp [hg]
    · simp only [hg, ite_false]
      by_cases hp : (!n.replayed || n.families < 2) = true
      · simp only [hp, ite_true]
        cases hb : n.baseVerdict <;> decide
      · simp only [hp, Bool.false_eq_true, ite_false]
        exact Verdict.rank_meet_le_left n.baseVerdict .waiting

/-- Theorem 1b (`silence_monotone_finding`):
    Adding an open `finding@1` forces verdict to `DO_NOT_RELY`, hence `rely (addOpenFinding n) ≤ rely n`. -/
theorem silence_monotone_finding (n : NodeState) : rely (addOpenFinding n) ≤ rely n := by
  show (rely (addOpenFinding n)).rank ≤ (rely n).rank
  unfold rely addOpenFinding
  simp only [Nat.succ_pos, ite_true]
  exact Nat.zero_le _

/-- Combined Theorem 1 (`silence_monotone`):
    Any monotonic increase in `silentGaps` or `openFindings` never increases `rely`. -/
theorem silence_monotone (n n' : NodeState)
    (hBase : n'.baseVerdict = n.baseVerdict)
    (hRep  : n'.replayed = n.replayed)
    (hFam  : n'.families = n.families)
    (hGap  : n.silentGaps ≤ n'.silentGaps)
    (hFind : n.openFindings ≤ n'.openFindings) :
    rely n' ≤ rely n := by
  show (rely n').rank ≤ (rely n).rank
  unfold rely
  rw [hBase, hRep, hFam]
  by_cases hf' : n'.openFindings > 0
  · simp [hf']
  · have hf : ¬ (n.openFindings > 0) := fun h => hf' (Nat.lt_of_lt_of_le h hFind)
    simp only [hf', hf, ite_false]
    by_cases hg' : n'.silentGaps > 0
    · simp only [hg', ite_true]
      by_cases hg : n.silentGaps > 0
      · simp [hg]
      · simp only [hg, ite_false]
        by_cases hp : (!n.replayed || n.families < 2) = true
        · simp only [hp, ite_true]
          cases n.baseVerdict <;> decide
        · simp only [hp, Bool.false_eq_true, ite_false]
          exact Verdict.rank_meet_le_left n.baseVerdict .waiting
    · have hg : ¬ (n.silentGaps > 0) := fun h => hg' (Nat.lt_of_lt_of_le h hGap)
      simp [hg', hg]

/-- Roles under `Assume I am already compromised`:
    Steward / `pr/owner` acts exclusively as a safety brake (veto/downgrade), never elevation. -/
inductive StewardAction where
  | vetoFinding
  | recordSilentGap
  | supersede
  | noOp
  deriving DecidableEq, Repr

def applySteward (act : StewardAction) (n : NodeState) : NodeState :=
  match act with
  | .vetoFinding     => addOpenFinding n
  | .recordSilentGap => addSilentGap n
  | .supersede       => { n with baseVerdict := Verdict.meet n.baseVerdict .superseded }
  | .noOp            => n

/-- Theorem 2 (`steward_cannot_elevate`):
    Every valid transition performed by `pr/owner` or a human steward satisfies `rely s' ≤ rely s`. -/
theorem steward_cannot_elevate (act : StewardAction) (s : NodeState) :
    rely (applySteward act s) ≤ rely s := by
  cases act with
  | vetoFinding => exact silence_monotone_finding s
  | recordSilentGap => exact silence_monotone_gap s
  | noOp => exact Nat.le_refl _
  | supersede =>
    show (rely { s with baseVerdict := Verdict.meet s.baseVerdict .superseded }).rank ≤ (rely s).rank
    unfold rely
    dsimp only
    by_cases hf : s.openFindings > 0
    · simp [hf]
    · simp only [hf, ite_false]
      by_cases hg : s.silentGaps > 0
      · simp only [hg, ite_true]
        cases s.baseVerdict <;> decide
      · simp only [hg, ite_false]
        by_cases hp : (!s.replayed || s.families < 2) = true
        · simp only [hp, ite_true]
          cases s.baseVerdict <;> decide
        · simp only [hp, Bool.false_eq_true, ite_false]
          exact Verdict.rank_meet_le_left s.baseVerdict .superseded

/-- Fold-confined bilateral pact settlement model (Axiom 2: Bounded Loss). -/
structure PactOutcome where
  budgetBefore : Nat
  escrowLocked : Nat
  slashApplied : Nat
  confined     : slashApplied ≤ escrowLocked
  solvent      : escrowLocked ≤ budgetBefore

def remainingAtp (p : PactOutcome) : Nat :=
  p.budgetBefore - p.slashApplied

/-- Theorem 3 (`pact_bounded_loss`):
    Under `escrow ≤ E_a` and fold confinement (`slashApplied ≤ escrow`),
    remaining ATP satisfies `E'_a ≥ E_a - escrow` regardless of counterparty behavior. -/
theorem pact_bounded_loss (p : PactOutcome) :
    p.budgetBefore - p.escrowLocked ≤ remainingAtp p := by
  unfold remainingAtp
  exact Nat.sub_le_sub_left p.confined p.budgetBefore

/-- Spore identity and relational authority records (Manifesto Thesis 2). -/
structure Spore where
  pk      : String
  family  : String
  atp     : Nat
  grants  : List String
  pacts   : List String
  deriving DecidableEq, Repr

/-- Forking a spore mints a fresh cryptographic key and drops all relational `grant@1` / `pact@1`. -/
def forkSpore (s : Spore) (freshPk : String) : Spore :=
  { pk     := freshPk
  , family := s.family
  , atp    := 0
  , grants := []
  , pacts  := [] }

/-- Theorem 4 (`fork_drops_grants`, Manifesto Thesis 2):
    A forked spore receives `freshPk` (distinct when `freshPk ≠ s.pk`) and strictly empty `grants` and `pacts`. -/
theorem fork_drops_grants (s : Spore) (freshPk : String) (hFresh : freshPk ≠ s.pk) :
    (forkSpore s freshPk).pk ≠ s.pk ∧
    (forkSpore s freshPk).grants = [] ∧
    (forkSpore s freshPk).pacts = [] := by
  unfold forkSpore
  exact ⟨hFresh, rfl, rfl⟩

#print axioms silence_monotone
#print axioms steward_cannot_elevate
#print axioms pact_bounded_loss
#print axioms fork_drops_grants

end Vars1.Niche
