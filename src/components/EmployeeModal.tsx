import { ArrowDown, ArrowUp, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { EmployeeDraft, Role, RolesMap } from "../types";

interface EmployeeModalProps {
  mode: "create" | "edit";
  initialData: EmployeeDraft;
  roles: Role[];
  rolesMap: RolesMap;
  onClose: () => void;
  onSave: (employee: EmployeeDraft) => void;
}

export function EmployeeModal({
  mode,
  initialData,
  roles,
  rolesMap,
  onClose,
  onSave,
}: EmployeeModalProps) {
  const [form, setForm] = useState<EmployeeDraft>(initialData);

  const sortedSkills = [...form.skills].sort((a, b) => a.priority - b.priority);

  const toggleSkill = (roleId: string): void => {
    const exists = sortedSkills.some((s) => s.roleId === roleId);
    const next = exists
      ? sortedSkills
          .filter((s) => s.roleId !== roleId)
          .map((s, idx) => ({ ...s, priority: idx + 1 }))
      : [...sortedSkills, { roleId, priority: sortedSkills.length + 1 }];
    setForm({ ...form, skills: next });
  };

  const moveSkill = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    if (target < 0 || target >= sortedSkills.length) return;
    const copy = [...sortedSkills];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    setForm({
      ...form,
      skills: copy.map((s, idx) => ({ ...s, priority: idx + 1 })),
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      sortedSkills.length === 0
    )
      return;
    onSave({
      ...form,
      weeklyContractHours:
        form.status === "EXTRA" ? null : Number(form.weeklyContractHours) || 35,
      maxHoursPerDay: Number(form.maxHoursPerDay) || 10,
      maxHoursPerWeek: Number(form.maxHoursPerWeek) || 48,
      skills: sortedSkills,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#111827] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 className="text-sm font-bold text-white">
            {mode === "create"
              ? "Nouvel équipier / Extra"
              : `Modifier ${form.firstName} ${form.lastName}`}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Prénom
              </label>
              <input
                required
                type="text"
                value={form.firstName}
                onChange={(e) =>
                  setForm({ ...form, firstName: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Nom</label>
              <input
                required
                type="text"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Statut
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    status: "CONTRACT",
                    weeklyContractHours: form.weeklyContractHours ?? 35,
                  })
                }
                className={`py-2 rounded-xl border text-xs font-semibold ${
                  form.status === "CONTRACT"
                    ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                    : "bg-[#0B0F19] border-slate-800 text-slate-400"
                }`}
              >
                Sous contrat (CDI / CDD)
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    status: "EXTRA",
                    weeklyContractHours: null,
                  })
                }
                className={`py-2 rounded-xl border text-xs font-semibold ${
                  form.status === "EXTRA"
                    ? "bg-amber-500/20 border-amber-500 text-amber-300"
                    : "bg-[#0B0F19] border-slate-800 text-slate-400"
                }`}
              >
                EXTRA (sans contrat)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {form.status === "CONTRACT" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Contrat / sem.
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={form.weeklyContractHours ?? 35}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      weeklyContractHours: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-sm text-white"
                />
              </div>
            )}
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Max / jour (h)
              </label>
              <input
                type="number"
                min="1"
                max="16"
                value={form.maxHoursPerDay}
                onChange={(e) =>
                  setForm({ ...form, maxHoursPerDay: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Max / sem. (h)
              </label>
              <input
                type="number"
                min="1"
                max="70"
                value={form.maxHoursPerWeek}
                onChange={(e) =>
                  setForm({ ...form, maxHoursPerWeek: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-2">
              Postes maîtrisés (cliquez pour ajouter/retirer)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r) => {
                const active = sortedSkills.some((s) => s.roleId === r.id);
                return (
                  <button
                    type="button"
                    key={r.id}
                    onClick={() => toggleSkill(r.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                      active
                        ? "text-white"
                        : "bg-[#0B0F19] border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: `${r.color}30`,
                            borderColor: r.color,
                            color: r.color,
                          }
                        : undefined
                    }
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>

          {sortedSkills.length > 0 && (
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="text-[11px] font-semibold text-slate-300">
                Ordre de priorité (utilisé lors de l'auto-planification)
              </div>
              {sortedSkills.map((sk, idx) => {
                const r = rolesMap[sk.roleId];
                if (!r) return null;
                return (
                  <div
                    key={sk.roleId}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#111827] border border-slate-800"
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-indigo-400">
                        #{idx + 1}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: r.color }}
                      />
                      <span className="text-white font-medium">{r.name}</span>
                      <span className="text-[10px] text-slate-500">
                        ({r.department})
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSkill(idx, -1)}
                        className="p-1 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedSkills.length - 1}
                        onClick={() => moveSkill(idx, 1)}
                        className="p-1 rounded hover:bg-slate-800 text-slate-400 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
            >
              Enregistrer la fiche
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
