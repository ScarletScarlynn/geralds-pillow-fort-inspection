export const START_OVER_LABEL = 'Start Over and Clear the Log';

export function butlerIncidentLine(incident) {
  return `Entry ${incident.id}: at ${incident.checkpointName}, the clipboard tipped and Gerald issued a full unnecessary apology to the pillow.`;
}

export function getButlerLog(state) {
  const entries = state.incidents.map(butlerIncidentLine);
  const sorries = `Unnecessary sorries recorded: ${state.unnecessarySorries}`;
  const jar = `Joint jar inspection fund: ${state.jar} credits`;
  const badge = getBadgeStatus(state);
  const stormQuiet = state.lost
    ? 'Storm-quiet report: Gerald has been escorted to the couch and instructed to think about what he has done.'
    : 'Storm-quiet report: the fort held. Gerald is damp but dignified.';
  return { entries, sorries, jar, stormQuiet, badge };
}

export function getBadgeStatus(state) {
  if (state.lost) {
    return 'The laminated badge has been retired to the joint jar for safekeeping.';
  }
  if (state.incidents.length === 0) {
    return 'The laminated badge survives with full dignity.';
  }
  return 'The laminated badge survives, though it now carries the faint scent of marshmallow and regret.';
}
