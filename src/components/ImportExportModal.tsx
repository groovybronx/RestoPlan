import { Modal } from "./Modal";
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import {
  type ImportMergeHints,
  parseImportJsonText,
  type ParseImportResult,
} from "../storage/importExport";
import type { Database, DatabaseSnapshot, ImportMode } from "../types";

interface ImportExportModalProps {
  snapshots: DatabaseSnapshot[];
  onClose: () => void;
  onExportJson: () => void;
  onImportDatabase: (
    incoming: Database,
    mode: ImportMode,
    mergeHints?: ImportMergeHints,
  ) => Promise<void>;
  onCreateSnapshot: (reason: string) => Promise<void>;
  onRestoreSnapshot: (snapshot: DatabaseSnapshot) => Promise<void>;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
}

export function ImportExportModal({
  snapshots,
  onClose,
  onExportJson,
  onImportDatabase,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}: ImportExportModalProps) {
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [parsedImport, setParsedImport] = useState<ParseImportResult | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const readRequestIdRef = useRef<number>(0);
  const activeReaderRef = useRef<FileReader | null>(null);

  useEffect(
    () => () => {
      activeReaderRef.current?.abort();
      activeReaderRef.current = null;
    },
    [],
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const requestId = ++readRequestIdRef.current;
    activeReaderRef.current?.abort();
    activeReaderRef.current = null;
    setErrorMsg(null);
    setParsedImport(null);
    if (!file) return;

    const reader = new FileReader();
    activeReaderRef.current = reader;
    reader.onload = () => {
      if (readRequestIdRef.current !== requestId) return;
      activeReaderRef.current = null;
      const content = typeof reader.result === "string" ? reader.result : "";
      const result = parseImportJsonText(content);
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      setParsedImport(result);
    };
    reader.onerror = () => {
      if (readRequestIdRef.current !== requestId) return;
      activeReaderRef.current = null;
      setErrorMsg("Erreur lors de la lecture du fichier sélectionné.");
    };
    reader.readAsText(file);
  };

  const handleApplyImport = async (): Promise<void> => {
    if (!parsedImport) return;
    setIsBusy(true);
    try {
      await onImportDatabase(
        parsedImport.database,
        importMode,
        parsedImport.mergeHints,
      );
      setParsedImport(null);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Échec de l'importation en base IndexedDB.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleManualSnapshot = async (): Promise<void> => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      await onCreateSnapshot("Sauvegarde manuelle");
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Impossible de créer le snapshot local.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestore = async (snap: DatabaseSnapshot): Promise<void> => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      await onRestoreSnapshot(snap);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Échec de la restauration du snapshot.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteSnapshot = async (snapshotId: string): Promise<void> => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      await onDeleteSnapshot(snapshotId);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Échec de la suppression du snapshot.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} titleId="import-export-title" variant="center">
      <div className="w-full max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <DatabaseBackup className="w-5 h-5 text-indigo-400" />
            <div>
              <h3
                id="import-export-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Sauvegardes, Import & Export (IndexedDB)
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Stockage local persistant avec snapshots automatiques rotatifs
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Import / Export JSON */}
          <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <FileJson className="w-4 h-4 text-emerald-400" />
                Export & Import JSON
              </div>
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Exporter la base JSON
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-600 dark:text-slate-400">
                Mode d'importation :
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setImportMode("merge")}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    importMode === "merge"
                      ? "bg-indigo-500/15 border-indigo-500 text-slate-900 dark:text-white"
                      : "bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="text-xs font-bold">Fusionner par ID</div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Met à jour les éléments existants et ajoute les nouveaux
                    sans rien effacer.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode("replace")}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    importMode === "replace"
                      ? "bg-rose-500/15 border-rose-500 text-slate-900 dark:text-white"
                      : "bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="text-xs font-bold">
                    Remplacer toute la base
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Écrase l'existant après création d'un snapshot automatique
                    de secours.
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Choisir un fichier .json
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <span className="text-[11px] text-slate-500">
                Un snapshot de secours est créé automatiquement avant chaque
                import.
              </span>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {parsedImport && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-3">
                <div className="flex items-start gap-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Fichier valide prêt à importer (
                      {importMode === "merge" ? "Fusion" : "Remplacement"})
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300/80 mt-0.5">
                      {parsedImport.counts.roles} postes ·{" "}
                      {parsedImport.counts.employees} employés ·{" "}
                      {parsedImport.counts.shifts} shifts ·{" "}
                      {parsedImport.counts.absences} absences ·{" "}
                      {parsedImport.counts.unavailabilities} indisponibilités
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleApplyImport()}
                  className={`w-full py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50 ${
                    importMode === "replace"
                      ? "bg-rose-600 hover:bg-rose-500"
                      : "bg-emerald-600 hover:bg-emerald-500"
                  }`}
                >
                  {importMode === "replace"
                    ? "Confirmer le remplacement complet"
                    : "Appliquer la fusion par ID"}
                </button>
              </div>
            )}
          </div>

          {/* Snapshots history */}
          <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <ArchiveRestore className="w-4 h-4 text-indigo-400" />
                Snapshots locaux ({snapshots.length}/15)
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleManualSnapshot()}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-xs font-semibold text-indigo-800 dark:text-indigo-300 disabled:opacity-50"
              >
                + Créer un snapshot
              </button>
            </div>

            {snapshots.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">
                Aucun snapshot enregistré pour le moment.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {snap.reason}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400">
                        {new Date(snap.createdAt).toLocaleString("fr-FR")} ·{" "}
                        {snap.data.employees.length} employés ·{" "}
                        {snap.data.shifts.length} shifts
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRestore(snap)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:text-white transition-colors"
                      >
                        Restaurer
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label="Supprimer ce snapshot"
                        onClick={() => void handleDeleteSnapshot(snap.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                        title="Supprimer ce snapshot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
