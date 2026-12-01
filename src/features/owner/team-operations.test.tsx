import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TeamOperationsPanel } from '../../../owner-ui/src/components/team/TeamOperationsPanel';
import { loadTeamOperations, saveTeamWorkDay } from '../../../owner-ui/src/services/ownerTeamOperations';

vi.mock('../../../owner-ui/src/services/ownerTeamOperations', () => ({ loadTeamOperations: vi.fn(), saveTeamWorkDay: vi.fn(), appendTeamJournal: vi.fn() }));
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const data = (revision = 1) => ({ days: [{ date: today, revision, startsAtUtc: today + (revision === 1 ? 'T12:00:00Z' : 'T13:00:00Z'), endsAtUtc: today + 'T21:00:00Z', plannedBreakMinutes: 30, state: 'Scheduled', plannedMinutes: 510, workedMinutes: null, extraMinutes: null, lateMinutes: null, earlyEntryMinutes: null, earlyExitMinutes: null }], entries: [], workedDays: 0, absences: 0, lateDays: 0, workedMinutes: 0, extraMinutes: 0, extraAmount: null, payPolicy: null });
beforeEach(() => { vi.mocked(loadTeamOperations).mockReset(); vi.mocked(saveTeamWorkDay).mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('keeps a draft in another form when a saved schedule reloads its revision', async () => {
  let refreshed!: (value: ReturnType<typeof data>) => void;
  const refresh = new Promise<ReturnType<typeof data>>(resolve => { refreshed = resolve; });
  vi.mocked(loadTeamOperations).mockResolvedValueOnce(data()).mockReturnValueOnce(refresh).mockResolvedValue(data(2));
  vi.mocked(saveTeamWorkDay).mockResolvedValue(undefined);
  render(<TeamOperationsPanel area="attendance" memberId={1} memberName="Sintético" />);
  const start = await screen.findByLabelText('Início previsto');
  fireEvent.change(screen.getByLabelText('Observação'), { target: { value: 'Rascunho de ponto não salvo' } });
  fireEvent.change(start, { target: { value: '10:00' } });
  fireEvent.submit(start.closest('form')!);
  await waitFor(() => expect(loadTeamOperations).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('button', { name: 'Salvar escala' })).toBeDisabled();
  await act(async () => refreshed(data(2)));
  await waitFor(() => expect(screen.getByLabelText('Início previsto')).toHaveValue('10:00'));
  expect(screen.getByLabelText('Observação')).toHaveValue('Rascunho de ponto não salvo');
  expect(saveTeamWorkDay).toHaveBeenCalledWith(1, today, { start: '10:00', end: '18:00', breakMinutes: 30, revision: 1 });
  fireEvent.submit(screen.getByLabelText('Início previsto').closest('form')!);
  await waitFor(() => expect(saveTeamWorkDay).toHaveBeenCalledTimes(2));
  expect(vi.mocked(saveTeamWorkDay).mock.calls[1][2].revision).toBe(2);
});

it('preserves an unsaved journal unless the user confirms a competence change', async () => {
  vi.mocked(loadTeamOperations).mockResolvedValue(data());
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<TeamOperationsPanel area="journal" memberId={1} memberName="Sintético" />);
  const note = await screen.findByLabelText('Observação administrativa');
  fireEvent.change(note, { target: { value: 'Nota ainda não enviada' } });
  const month = screen.getByLabelText('Competência');
  fireEvent.change(month, { target: { value: '2026-11' } });
  expect(month).toHaveValue(today.slice(0, 7));
  expect(note).toHaveValue('Nota ainda não enviada');
  confirm.mockReturnValue(true);
  fireEvent.change(month, { target: { value: '2026-11' } });
  await waitFor(() => expect(screen.getByLabelText('Data da ocorrência')).toHaveValue('2026-11-01'));
  expect(screen.getByLabelText('Observação administrativa')).toHaveValue('');
});

it('retries only the read after a committed schedule cannot reload its revision', async () => {
  vi.mocked(loadTeamOperations).mockResolvedValueOnce(data()).mockRejectedValueOnce(new Error('Consulta indisponível')).mockResolvedValue(data(2));
  vi.mocked(saveTeamWorkDay).mockResolvedValue(undefined);
  render(<TeamOperationsPanel area="attendance" memberId={1} memberName="Sintético" />);
  const start = await screen.findByLabelText('Início previsto');
  fireEvent.change(screen.getByLabelText('Observação'), { target: { value: 'Outro rascunho' } });
  fireEvent.change(start, { target: { value: '10:00' } });
  fireEvent.submit(start.closest('form')!);
  const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
  expect(screen.getByRole('status')).toHaveTextContent('Registro confirmado pelo servidor.');
  expect(screen.getByRole('button', { name: 'Salvar escala' })).toBeDisabled();
  fireEvent.submit(screen.getByLabelText('Início previsto').closest('form')!);
  expect(saveTeamWorkDay).toHaveBeenCalledTimes(1);
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar escala' })).toBeEnabled());
  expect(screen.getByLabelText('Início previsto')).toHaveValue('10:00');
  expect(screen.getByLabelText('Observação')).toHaveValue('Outro rascunho');
  expect(saveTeamWorkDay).toHaveBeenCalledTimes(1);
  fireEvent.submit(screen.getByLabelText('Início previsto').closest('form')!);
  await waitFor(() => expect(saveTeamWorkDay).toHaveBeenCalledTimes(2));
  expect(vi.mocked(saveTeamWorkDay).mock.calls[1][2].revision).toBe(2);
});

it('keeps a rejected write editable without reporting success or retrying a read', async () => {
  vi.mocked(loadTeamOperations).mockResolvedValue(data());
  vi.mocked(saveTeamWorkDay).mockRejectedValue(new Error('Gravação recusada'));
  render(<TeamOperationsPanel area="attendance" memberId={1} memberName="Sintético" />);
  const start = await screen.findByLabelText('Início previsto');
  fireEvent.change(start, { target: { value: '10:00' } });
  fireEvent.submit(start.closest('form')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('Gravação recusada');
  expect(start).toHaveValue('10:00');
  expect(screen.getByRole('button', { name: 'Salvar escala' })).toBeEnabled();
  expect(screen.queryByText('Registro confirmado pelo servidor.')).not.toBeInTheDocument();
  expect(loadTeamOperations).toHaveBeenCalledTimes(1);
});
