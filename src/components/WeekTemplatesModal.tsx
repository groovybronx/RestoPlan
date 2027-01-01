import {
  AlertTriangle,
  BookmarkPlus,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  Pencil,
  Trash2,
  UserX,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import {
  getWeekTemplateTotalHours,
  previewWeekTemplateApplication,
  type SkippedAbsenceEntry,
} from "../domain/weekTemplates";
import type {
  Database,
  DateInfo,
  RolesMap,
  ServiceType,
  Shift,
  UnderstaffedSlot,
  WeekTemplate,
  WeekTemplateShift,
} from "../types";
import { employeeSlotKey } from "../utils/keys";
import { DEFAULT_LOCALE, formatHours, formatServiceLabel } from "../utils/time";
import { Modal, ModalHeader } from "./Modal";

interface WeekTemplatesModalProps {
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  periodLabel: string;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  isWeekPublished: boolean;
  hasLockedDates: boolean;
  getHalfDayConfig: HalfDayConfigGetter;
  onSaveTemplate: (name: string, description?: string) => WeekTemplate | null;
  onRenameTemplate: (
    templateId: string,
    name: string,
    description?: string,
  ) => boolean;
  onDeleteTemplate: (templateId: string) => void;
  onApplyTemplate: (template: WeekTemplate) => Promise<boolean>;
  onClose: () => void;
}

interface PreviewEmployeeRow {
  employeeId: string;
  label: string;
  status: "active" | "inactive" | "missing";
  shiftsByDay: Map<number, WeekTemplateShift[]>;
}

function formatCreatedDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString(DEFAULT_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function WeekTemplatesModal({
  db,
  activeMonday,
  weekDates,
  weekShifts,
  periodLabel,
  activeServices,
  rolesMap,
  isWeekPublished,
  hasLockedDates,
  getHalfDayConfig,
  onSaveTemplate,
  onRenameTemplate,
  onDeleteTemplate,
  onApplyTemplate,
  onClose,
}: WeekTemplatesModalProps) {
  const templates = useMemo(() => db.weekTemplates ?? [], [db.weekTemplates]);
  const workedWeekShiftCount = useMemo(
    () => weekShifts.filter((s) => s.status === "WORKED").length,
    [weekShifts],
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    templates[0]?.id ?? null,
  );
  const [showCreateForm, setShowCreateForm] = useState<boolean>(
    templates.length === 0,
  );
  const [newName, setNewName] = useState<string>("");
  const [newDescription, setNewDescription] = useState<string>("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editDescription, setEditDescription] = useState<string>("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0] ?? null,
    [templates, selectedId],
  );

  const preview = useMemo(() => {
    if (!selectedTemplate) return null;
    return previewWeekTemplateApplication({
      template: selectedTemplate,
      db,
      activeMonday,
      weekDates,
      activeServices,
    });
  }, [selectedTemplate, db, activeMonday, weekDates, activeServices]);

  const employeeRows = useMemo<PreviewEmployeeRow[]>(() => {
    if (!selectedTemplate) return [];
    const employeeById = new Map(db.employees.map((e) => [e.id, e]));
    const rowsById = new Map<string, PreviewEmployeeRow>();

    for (const shift of selectedTemplate.shifts) {
      if (!shift.employeeId) continue;
      let row = rowsById.get(shift.employeeId);
      if (!row) {
        const emp = employeeById.get(shift.employeeId);
        row = {
          employeeId: shift.employeeId,
          label: emp
            ? `${emp.firstName} ${emp.lastName}`.trim()
            : "Équipier supprimé",
          status: !emp ? "missing" : emp.active ? "active" : "inactive",
          shiftsByDay: new Map(),
        };
        rowsById.set(shift.employeeId, row);
      }
      const list = row.shiftsByDay.get(shift.dayOfWeek) ?? [];
      list.push(shift);
      row.shiftsByDay.set(shift.dayOfWeek, list);
    }

    return Array.from(rowsById.values()).sort((a, b) => {
      if (a.status === "active" && b.status !== "active") return -1;
      if (a.status !== "active" && b.status === "active") return 1;
      return a.label.localeCompare(b.label, "fr");
    });
  }, [selectedTemplate, db.employees]);

  const skippedAbsenceLookup = useMemo(() => {
    const map = new Map<string, SkippedAbsenceEntry>();
    if (!preview) return map;
    for (const entry of preview.skippedAbsences) {
      if (!entry.shift.employeeId) continue;
      const key = employeeSlotKey(
        entry.shift.employeeId,
        entry.shift.dayOfWeek,
        entry.shift.service,
      );
      map.set(key, entry);
    }
    return map;
  }, [preview]);

  const understaffedByDate = useMemo(() => {
    const map = new Map<string, UnderstaffedSlot[]>();
    if (!preview) return map;
    for (const slot of preview.analytics.understaffedSlots) {
      const list = map.get(slot.dateIso) ?? [];
      list.push(slot);
      map.set(slot.dateIso, list);
    }
    return map;
  }, [preview]);

  const cannotApplyReason = isWeekPublished
    ? "Cette semaine est publiée et verrouillée. Repassez en brouillon pour appliquer un modèle."
    : hasLockedDates
      ? "Une ou plusieurs journées de cette semaine sont verrouillées. Déverrouillez-les avant d'appliquer un modèle."
      : null;

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const created = onSaveTemplate(newName, newDescription);
    if (!created) return;
    setSelectedId(created.id);
    setNewName("");
    setNewDescription("");
    setShowCreateForm(false);
  };

  const startRename = (tpl: WeekTemplate): void => {
    setEditingId(tpl.id);
    setEditName(tpl.name);
    setEditDescription(tpl.description ?? "");
    setConfirmDeleteId(null);
  };

  const handleRenameSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!editingId) return;
    if (onRenameTemplate(editingId, editName, editDescription)) {
      setEditingId(null);
    }
  };

  const handleConfirmDelete = (templateId: string): void => {
    onDeleteTemplate(templateId);
    setConfirmDeleteId(null);
    if (selectedId === templateId) {
      const remaining = templates.filter((t) => t.id !== templateId);
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  const handleApplyClick = async (): Promise<void> => {
    if (!selectedTemplate || cannotApplyReason) return;
    setIsApplying(true);
    try {
      const applied = await onApplyTemplate(selectedTemplate);
      if (applied) onClose();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Modal onClose={onClose} titleId="week-templates-title">
      <div className="w-full max-w-6xl max-h-[90vh] rp-modal-panel flex flex-col overflow-hidden">
        {/* Header */}
        <ModalHeader
          titleId="week-templates-title"
          leading={
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <CalendarRange className="w-5 h-5" />
            </div>
          }
          title="Emplois du temps types"
          titleClassName="text-base font-bold text-fg truncate"
          subtitle={`Semaine cible : ${periodLabel}`}
          subtitleClassName="text-xs text-fg-muted truncate"
          closeLabel="Fermer la fenêtre des emplois du temps types"
          onClose={onClose}
          actions={
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              disabled={workedWeekShiftCount === 0}
              title={
                workedWeekShiftCount === 0
                  ? "Ajoutez au moins un créneau travaillé sur cette semaine pour créer un modèle"
                  : "Enregistrer la semaine affichée comme emploi du temps type"
              }
              className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Enregistrer cette semaine
            </button>
          }
        />

        {/* Save current week form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="px-5 py-3.5 bg-subtle/60 border-b border-border flex flex-wrap items-end gap-3 shrink-0"
          >
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="wtpl-name-input"
                className="block text-[11px] font-semibold text-fg-secondary mb-1"
              >
                Nom du modèle *
              </label>
              <input
                id="wtpl-name-input"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex. Rotation A, Haute saison, Terrasse…"
                className="w-full h-9 px-3 rounded-lg bg-surface border border-border text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div className="flex-1 min-w-[220px]">
              <label
                htmlFor="wtpl-desc-input"
                className="block text-[11px] font-semibold text-fg-secondary mb-1"
              >
                Description (optionnel)
              </label>
              <input
                id="wtpl-desc-input"
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Ex. Équipe complète week-end pair"
                className="w-full h-9 px-3 rounded-lg bg-surface border border-border text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!newName.trim() || workedWeekShiftCount === 0}
                className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                Enregistrer ({workedWeekShiftCount} créneau
                {workedWeekShiftCount > 1 ? "x" : ""})
              </button>
              {templates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="h-9 px-3 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover transition-colors"
                >
                  Annuler
                </button>
              )}
            </div>
          </form>
        )}

        {/* Main 2-column body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[280px_1fr] overflow-hidden">
          {/* Left column: template list */}
          <aside className="border-b lg:border-b-0 lg:border-r border-border overflow-y-auto p-3 space-y-2 bg-subtle/30">
            {templates.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-border text-center space-y-1.5">
                <p className="text-xs font-semibold text-fg">
                  Aucun emploi du temps type
                </p>
                <p className="text-[11px] text-fg-muted">
                  Enregistrez la semaine affichée pour pouvoir la prévisualiser
                  et la réappliquer en un clic.
                </p>
              </div>
            ) : (
              templates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                const totalHours = getWeekTemplateTotalHours(
                  tpl,
                  db.settings.enableMealBreak,
                  db.settings.defaultBreakMinutes,
                );

                if (editingId === tpl.id) {
                  return (
                    <form
                      key={tpl.id}
                      onSubmit={handleRenameSubmit}
                      className="p-3 rounded-xl border border-accent bg-surface space-y-2"
                    >
                      <input
                        type="text"
                        required
                        aria-label="Nouveau nom du modèle"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg bg-subtle border border-border text-xs text-fg focus:outline-none focus:ring-2 focus:ring-accent/40"
                      />
                      <input
                        type="text"
                        aria-label="Nouvelle description du modèle"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description (optionnel)"
                        className="w-full h-8 px-2.5 rounded-lg bg-subtle border border-border text-xs text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium text-fg-secondary hover:bg-hover"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-md bg-accent text-white text-[11px] font-semibold"
                        >
                          Valider
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/10"
                        : "border-border bg-surface hover:bg-hover/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(tpl.id);
                        setConfirmDeleteId(null);
                      }}
                      className="w-full text-left p-3 pb-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-fg leading-snug">
                          {tpl.name}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-subtle text-fg-secondary shrink-0">
                          {tpl.shifts.length} cr.
                        </span>
                      </div>
                      {tpl.description && (
                        <p className="text-[11px] text-fg-muted mt-0.5 line-clamp-2">
                          {tpl.description}
                        </p>
                      )}
                      <div className="flex items-center gap-2.5 mt-2 text-[10px] text-fg-muted">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatHours(totalHours)}
                        </span>
                        <span>{formatCreatedDate(tpl.createdAt)}</span>
                      </div>
                    </button>

                    <div className="px-3 pb-2.5 pt-1 flex items-center justify-end gap-1 border-t border-border/50">
                      {confirmDeleteId === tpl.id ? (
                        <div className="flex items-center gap-1.5 w-full justify-between">
                          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                            Supprimer ?
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 rounded text-[11px] text-fg-secondary hover:bg-hover"
                            >
                              Non
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(tpl.id)}
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700"
                            >
                              Oui
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startRename(tpl)}
                            aria-label={`Renommer le modèle ${tpl.name}`}
                            title="Renommer"
                            className="p-1 rounded-md text-fg-muted hover:text-fg hover:bg-hover transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tpl.id)}
                            aria-label={`Supprimer le modèle ${tpl.name}`}
                            title="Supprimer"
                            className="p-1 rounded-md text-fg-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </aside>

          {/* Right column: live preview of selected template */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {!selectedTemplate || !preview ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-fg-muted p-6">
                <CalendarRange className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm font-semibold text-fg">
                  Prévisualisation de la semaine type
                </p>
                <p className="text-xs mt-1 max-w-md">
                  Sélectionnez un modèle à gauche ou enregistrez la semaine en
                  cours pour inspecter son rendu sur {periodLabel} avant de
                  l&apos;appliquer.
                </p>
              </div>
            ) : (
              <>
                {/* Summary KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl border border-border bg-subtle/40">
                    <div className="text-[11px] text-fg-muted">
                      Créneaux appliqués
                    </div>
                    <div className="text-base font-bold text-fg mt-0.5">
                      {preview.plannedShifts.length}
                      <span className="text-xs font-normal text-fg-muted ml-1">
                        / {selectedTemplate.shifts.length}
                      </span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-subtle/40">
                    <div className="text-[11px] text-fg-muted">
                      Couverture prévue
                    </div>
                    <div className="text-base font-bold text-fg mt-0.5">
                      {preview.analytics.coverageRate}%
                    </div>
                  </div>
                  <div
                    className={`p-3 rounded-xl border ${
                      preview.totalMissingPositions > 0
                        ? "border-amber-500/40 bg-amber-500/10"
                        : "border-emerald-500/35 bg-emerald-500/10"
                    }`}
                  >
                    <div className="text-[11px] text-fg-muted">
                      Postes à pourvoir
                    </div>
                    <div
                      className={`text-base font-bold mt-0.5 flex items-center gap-1.5 ${
                        preview.totalMissingPositions > 0
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {preview.totalMissingPositions > 0 ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      {preview.totalMissingPositions}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-subtle/40">
                    <div className="text-[11px] text-fg-muted">
                      Créneaux remplacés
                    </div>
                    <div className="text-base font-bold text-fg mt-0.5">
                      {preview.replacedShiftCount}
                    </div>
                  </div>
                </div>

                {/* Warnings */}
                {cannotApplyReason && (
                  <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{cannotApplyReason}</span>
                  </div>
                )}

                {(preview.skippedAbsences.length > 0 ||
                  preview.skippedInactiveEmployees.length > 0 ||
                  preview.skippedClosedSlots > 0 ||
                  preview.skippedMissingRoles > 0) && (
                  <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs space-y-1.5">
                    <div className="font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Ajustements automatiques sur cette semaine
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-amber-900/90 dark:text-amber-100/90">
                      {preview.skippedAbsences.length > 0 && (
                        <li>
                          {preview.skippedAbsences.length} créneau
                          {preview.skippedAbsences.length > 1 ? "x" : ""} ignoré
                          {preview.skippedAbsences.length > 1 ? "s" : ""} pour
                          absence (poste laissé à pourvoir) :{" "}
                          {preview.skippedAbsences
                            .slice(0, 3)
                            .map((a) => `${a.employeeName} (${a.absenceShort})`)
                            .join(", ")}
                          {preview.skippedAbsences.length > 3
                            ? ` +${preview.skippedAbsences.length - 3}`
                            : ""}
                          .
                        </li>
                      )}
                      {preview.skippedInactiveEmployees.length > 0 && (
                        <li>
                          {preview.skippedInactiveEmployees.length} créneau
                          {preview.skippedInactiveEmployees.length > 1
                            ? "x"
                            : ""}{" "}
                          d&apos;équipier archivé ou supprimé non appliqués
                          (poste laissé à pourvoir).
                        </li>
                      )}
                      {preview.skippedClosedSlots > 0 && (
                        <li>
                          {preview.skippedClosedSlots} créneau
                          {preview.skippedClosedSlots > 1 ? "x" : ""} sur un
                          service actuellement fermé ignoré
                          {preview.skippedClosedSlots > 1 ? "s" : ""}.
                        </li>
                      )}
                      {preview.skippedMissingRoles > 0 && (
                        <li>
                          {preview.skippedMissingRoles} créneau
                          {preview.skippedMissingRoles > 1 ? "x" : ""} lié
                          {preview.skippedMissingRoles > 1 ? "s" : ""} à un
                          poste supprimé ignoré
                          {preview.skippedMissingRoles > 1 ? "s" : ""}.
                        </li>
                      )}
                    </ul>
                  </div>
                )}

                {/* Preview grid */}
                <div className="rounded-xl border border-border overflow-x-auto">
                  <table className="w-full border-collapse text-xs min-w-[680px]">
                    <thead>
                      <tr className="bg-subtle/60 border-b border-border">
                        <th className="text-left px-3 py-2 font-semibold text-fg-secondary w-36">
                          Équipier
                        </th>
                        {weekDates.map((d) => (
                          <th
                            key={d.iso}
                            className="text-left px-2 py-2 font-semibold text-fg-secondary border-l border-border/60"
                          >
                            <div className="capitalize">{d.short}</div>
                            <div className="text-[10px] font-normal text-fg-muted">
                              {d.dayNum} {d.monthShort}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {employeeRows.map((row) => (
                        <tr
                          key={row.employeeId}
                          className="border-b border-border/60 last:border-b-0"
                        >
                          <td className="px-3 py-2 align-top font-medium text-fg">
                            <div className="flex items-center gap-1.5">
                              {row.status !== "active" && (
                                <UserX className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              )}
                              <span
                                className={
                                  row.status !== "active"
                                    ? "line-through text-fg-muted"
                                    : ""
                                }
                              >
                                {row.label}
                              </span>
                            </div>
                            {row.status !== "active" && (
                              <div className="text-[10px] text-rose-600 dark:text-rose-400">
                                {row.status === "missing"
                                  ? "Supprimé"
                                  : "Archivé"}
                              </div>
                            )}
                          </td>
                          {weekDates.map((d) => {
                            const dayShifts =
                              row.shiftsByDay.get(d.dayOfWeek) ?? [];
                            return (
                              <td
                                key={d.iso}
                                className="px-1.5 py-1.5 align-top border-l border-border/60"
                              >
                                <div className="space-y-1">
                                  {dayShifts.map((shift, idx) => {
                                    const role = rolesMap[shift.roleId];
                                    const absEntry = shift.employeeId
                                      ? skippedAbsenceLookup.get(
                                          employeeSlotKey(
                                            shift.employeeId,
                                            shift.dayOfWeek,
                                            shift.service,
                                          ),
                                        )
                                      : undefined;
                                    const isSkipped =
                                      row.status !== "active" ||
                                      Boolean(absEntry) ||
                                      !role ||
                                      !activeServices.includes(shift.service) ||
                                      !getHalfDayConfig(
                                        d.dayOfWeek,
                                        shift.service,
                                      ).isOpen;

                                    return (
                                      <div
                                        key={`${shift.service}-${idx}`}
                                        className={`px-1.5 py-1 rounded-md border text-[10px] leading-tight ${
                                          isSkipped
                                            ? "bg-subtle/60 border-dashed border-border text-fg-muted opacity-75"
                                            : "bg-surface border-border"
                                        }`}
                                        style={
                                          !isSkipped && role
                                            ? {
                                                borderLeftWidth: 3,
                                                borderLeftColor: role.color,
                                              }
                                            : undefined
                                        }
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span
                                            className={`font-semibold truncate ${
                                              isSkipped ? "line-through" : ""
                                            }`}
                                          >
                                            {role?.name ?? "Poste supprimé"}
                                          </span>
                                          {absEntry ? (
                                            <span className="px-1 rounded bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold text-[9px] shrink-0">
                                              {absEntry.absenceShort}
                                            </span>
                                          ) : (
                                            <span className="text-[9px] text-fg-muted shrink-0">
                                              {formatServiceLabel(
                                                shift.service,
                                                db.settings.operationMode,
                                              )}
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[9px] text-fg-muted mt-0.5">
                                          {shift.startTime}–{shift.endTime}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}

                      {/* Vacant positions row */}
                      {preview.totalMissingPositions > 0 && (
                        <tr className="bg-amber-500/10 border-t-2 border-amber-500/35">
                          <td className="px-3 py-2 align-top font-bold text-amber-800 dark:text-amber-200">
                            <div className="flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Postes à pourvoir
                            </div>
                            <div className="text-[10px] font-normal text-amber-700 dark:text-amber-300 mt-0.5">
                              Affichés sur le planning après application
                            </div>
                          </td>
                          {weekDates.map((d) => {
                            const missing = understaffedByDate.get(d.iso) ?? [];
                            return (
                              <td
                                key={d.iso}
                                className="px-1.5 py-1.5 align-top border-l border-amber-500/25"
                              >
                                <div className="space-y-1">
                                  {missing.map((slot) => {
                                    const role = rolesMap[slot.roleId];
                                    return (
                                      <div
                                        key={`${slot.service}-${slot.roleId}`}
                                        className="px-1.5 py-1 rounded-md border border-dashed border-amber-500/50 bg-amber-500/15 text-[10px] text-amber-900 dark:text-amber-100 leading-tight"
                                      >
                                        <div className="font-semibold truncate">
                                          {role?.name ?? slot.roleId} ×
                                          {slot.missing}
                                        </div>
                                        <div className="text-[9px] text-amber-800/80 dark:text-amber-200/80">
                                          {formatServiceLabel(
                                            slot.service,
                                            db.settings.operationMode,
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-border bg-subtle/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-fg-muted">
            {selectedTemplate && preview ? (
              preview.replacedShiftCount > 0 ? (
                <span>
                  Remplacera les{" "}
                  <strong className="text-fg">
                    {preview.replacedShiftCount} créneau
                    {preview.replacedShiftCount > 1 ? "x" : ""}
                  </strong>{" "}
                  existants de cette semaine (snapshot automatique + annulable).
                </span>
              ) : (
                <span>
                  Appliquera ce modèle sur la semaine cible (action annulable).
                </span>
              )
            ) : (
              <span>
                Enregistrez vos semaines types (rotations, saisons, événements).
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover transition-colors"
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={() => void handleApplyClick()}
              disabled={
                !selectedTemplate || Boolean(cannotApplyReason) || isApplying
              }
              className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              {isApplying
                ? "Application…"
                : "Appliquer et remplacer la semaine"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
