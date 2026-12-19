import { rollDamage } from '../services/combatRolls.js';
import { sessionServiceInstance as sessionService } from '../services/sessions.js';

export async function list_sessions(req, res) {
  res.set('Cache-Control', 'no-store');
  return res.json(await sessionService.listSessions(req.user.id));
}

export async function create_session(req, res) {
  const { sessionId, joinCode } = await sessionService.createSession(req.user.id);
  return res.status(201).json({ sessionId, joinCode });
}

export async function update_encounter(req, res) {
  const { sessionId } = req.validated.params;
  const command = req.validated.body;
  if (command.type === 'damage') {
    const amount = rollDamage(command.attack);
    await sessionService.encounter(sessionId, req.user.id, { ...command, amount });
    return res.json({ amount });
  }
  await sessionService.encounter(sessionId, req.user.id, command);
  return res.status(204).end();
}

export async function resume_session(req, res) {
  const result = await sessionService.resumeSession(req.validated.params.sessionId, req.user.id);
  return res.json(result);
}

export async function join_session(req, res) {
  const { sessionId } = await sessionService.joinSession(req.user.id, req.validated.body.joinCode, req.validated.body.characterId);
  return res.status(200).json({ sessionId });
}

export async function leave_session(req, res) {
  const { sessionId } = req.validated.params;
  await sessionService.leaveSession(sessionId, req.user.id);
  return res.status(204).end();
}

export async function delete_session(req, res) {
  const { sessionId } = req.validated.params;
  await sessionService.endSession(sessionId, req.user.id);
  return res.status(204).end();
}

export async function get_session_snapshot(req, res) {
  const { sessionId } = req.validated.params;
  const snapshot = await sessionService.getSnapshot(sessionId, req.user.id);
  return res.status(200).json(snapshot);
}
