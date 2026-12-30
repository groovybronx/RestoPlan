import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ABSENCE_TYPE_META } from "../../domain/absences";
import type { Absence, AbsenceType } from "../../types";
import { formatDateISO } from "../../utils/time";
import { normalizeAbsenceDateRange } from "./employeeDrawerHelpers";

interface EmployeeAbsencesTabProps {
  employeeId: string;
  absences: Absence[];
  onAddAbsence: (absence: Omit<Absence, "id">) => void;
  onDeleteAbsence: (absenceId: string) => void;
}

export function EmployeeAbsencesTab({
  employeeId,
  absences,
  onAddAbsence,
  onDeleteAbsence,
}: EmployeeAbsencesTabProps) {
  const todayIso = formatDateISO(new Date());
  const [absType, setAbsType] = useState<AbsenceType>("CONGE_PAYE");
  const [absStart, setAbsStart] = useState<string>(todayIso);
  const [absEnd, setAbsEnd] = useState<string>(todayIso);
  const [absNote, setAbsNote] = useState<string>("");

  const handleAbsenceSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const range = normalizeAbsenceDateRange(absStart, absEnd);
    if (!range) return;
    onAddAbsence({
      employeeId,
      type: absType,
      startDate: range.startDate,
      endDate: range.endDate,
      note: absNote.trim() || undefined,
    });
    setAbsNote("");
  };

  return (
    <div className="space-y-2.5 rp-card-subtle p-3.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
        <CalendarOff className="w-3.5 h-3.5" />
        Absences & Congés ({absences.length})
      </div>

      {absences.length > 0 && (
        <div className="space-y-1.5">
          {absences.map((a) => {
            const meta = ABSENCE_TYPE_META[a.type];
            return (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-surface border border-border text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${meta.badge}`}
                    >
                      {meta.short}
                    </span>
                    <span className="text-fg font-medium truncate">
                      {a.startDate} → {a.endDate}
                    </span>
                  </div>
                  {a.note && (
                    <p className="text-[10px] text-fg-muted mt-0.5 truncate">
                      {a.note}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAbsence(a.id)}
                  aria-label="Supprimer l'absence"
                  className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                  title="Supprimer l'absence"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleAbsenceSubmit} className="space-y-2 pt-1">
        <select
          value={absType}
          onChange={(e) => setAbsType(e.target.value as AbsenceType)}
          className="w-full rp-input-sm"
        >
          <option value="CONGE_PAYE">Congés payés (CP)</option>
          <option value="MALADIE">Arrêt maladie (AM)</option>
          <option value="REPOS_EXC">Repos exceptionnel (RE)</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            required
            value={absStart}
            onChange={(e) => setAbsStart(e.target.value)}
            className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-[11px] text-fg"
          />
          <input
            type="date"
            required
            value={absEnd}
            onChange={(e) => setAbsEnd(e.target.value)}
            className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-[11px] text-fg"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Note optionnelle..."
            value={absNote}
            onChange={(e) => setAbsNote(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-surface border border-border-strong text-[11px] text-fg placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter
          </button>
        </div>
      </form>
    </div>
  );
}
