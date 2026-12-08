import { formatDateTime } from "../catalog/reservation-dates";

export const practiceDecisionLabels = { proceed: "Se realiza", do_not_proceed: "No se realiza" } as const;

export interface PracticeDecision {
  result: keyof typeof practiceDecisionLabels;
  reason: string;
  decidedAt: string;
}

export function PracticeDecisionStatus({ decision }: { decision: PracticeDecision }) {
  return (
    <div className="practice-decision">
      <span className={`badge reservation-status ${decision.result === "proceed" ? "success" : "warning"}`}>
        {practiceDecisionLabels[decision.result]}
      </span>
      <p>Motivo de la decisión: {decision.reason}</p>
      <p className="catalog-muted">Registrada el <time dateTime={decision.decidedAt}>{formatDateTime(decision.decidedAt)}</time></p>
    </div>
  );
}
