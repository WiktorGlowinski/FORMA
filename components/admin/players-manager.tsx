"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import { 
  UserPlus, 
  FileSpreadsheet, 
  Search, 
  X, 
  ShieldAlert,
  Camera,
  Upload,
  Loader2,
  Trash2,
  User,
  ArrowRightLeft,
  ArrowUpDown,
  ListChecks,
} from "lucide-react";
import {
  createPlayerAction,
  updatePlayerAction,
  deletePlayerAction,
  transferPlayerToTeamAction,
  updatePlayerAvatarAction,
} from "@/app/actions/admin";
import { uploadImageAction } from "@/app/actions/upload";
import { CsvImporterModal } from "@/components/admin/csv-importer";
import { RosterWizardModal } from "@/components/admin/roster-wizard/roster-wizard-modal";
import { DeleteConfirmation } from "@/components/admin/delete-confirmation";
import { PlayerActions } from "@/components/admin/players/player-actions";
import { PlayerAvatarButton } from "@/components/admin/players/player-avatar-button";
import { PlayerContact } from "@/components/admin/players/player-contact";
import type { PlayerItem, TeamChoice } from "@/components/admin/players/types";

type PlayerSort = "name-asc" | "name-desc" | "jersey-asc" | "jersey-desc" | "birth-desc" | "birth-asc";

const MONTHS = [
  { value: "01", label: "Styczeń (01)" },
  { value: "02", label: "Luty (02)" },
  { value: "03", label: "Marzec (03)" },
  { value: "04", label: "Kwiecień (04)" },
  { value: "05", label: "Maj (05)" },
  { value: "06", label: "Czerwiec (06)" },
  { value: "07", label: "Lipiec (07)" },
  { value: "08", label: "Sierpień (08)" },
  { value: "09", label: "Wrzesień (09)" },
  { value: "10", label: "Październik (10)" },
  { value: "11", label: "Listopad (11)" },
  { value: "12", label: "Grudzień (12)" },
];

export function PlayersManager({
  initialPlayers,
  teams,
  canUseAi = false,
}: {
  initialPlayers: PlayerItem[];
  teams: TeamChoice[];
  canUseAi?: boolean;
}) {
  const currentYear = new Date().getFullYear();
  const [players, setPlayers] = useState<PlayerItem[]>(initialPlayers);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeamFilter, setSelectedTeamFilter] = useState("all");
  const [sortBy, setSortBy] = useState<PlayerSort>("name-asc");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [isWizardModalOpen, setIsWizardModalOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return Boolean(sessionStorage.getItem("forma-roster-wizard-draft")?.trim());
    } catch {
      return false;
    }
  });
  const [wizardInitialText, setWizardInitialText] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return sessionStorage.getItem("forma-roster-wizard-draft") || "";
    } catch {
      return "";
    }
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.removeItem("forma-roster-wizard-draft");
    } catch {
      // ignore storage errors
    }
  }, []);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Stany formularza tworzenia nowego zawodnika
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [birthYear, setBirthYear] = useState(String(currentYear - 15));
  const [birthMonth, setBirthMonth] = useState("01");
  const [birthDay, setBirthDay] = useState("");
  const [teamId, setTeamId] = useState<string>(teams[0]?.id || "");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const addModalFileRef = useRef<HTMLInputElement>(null);
  
  // Dane kontaktowe gracza
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  
  // Dane kontaktowe rodzica
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  // Stan modalu bezpośredniej edycji zdjęcia konkretnego zawodnika
  const [avatarModalPlayer, setAvatarModalPlayer] = useState<PlayerItem | null>(null);
  const [isDirectUploading, setIsDirectUploading] = useState(false);
  const directFileInputRef = useRef<HTMLInputElement>(null);
  const [transferPlayer, setTransferPlayer] = useState<PlayerItem | null>(null);
  const [transferTeamId, setTransferTeamId] = useState("");
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<PlayerItem | null>(null);
  const [deletingPlayer, setDeletingPlayer] = useState<PlayerItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletePlayerError, setDeletePlayerError] = useState<string | null>(null);
  const [isConfirmingAvatarRemoval, setIsConfirmingAvatarRemoval] = useState(false);
  const [avatarRemovalError, setAvatarRemovalError] = useState<string | null>(null);
  const [isConfirmingNewAvatarRemoval, setIsConfirmingNewAvatarRemoval] = useState(false);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editJerseyNumber, setEditJerseyNumber] = useState("");
  const [editBirthYear, setEditBirthYear] = useState("");
  const [editBirthMonth, setEditBirthMonth] = useState("01");
  const [editBirthDay, setEditBirthDay] = useState("");
  const [editTeamId, setEditTeamId] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editParentName, setEditParentName] = useState("");
  const [editParentPhone, setEditParentPhone] = useState("");
  const [editParentEmail, setEditParentEmail] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);

  const numericBirthYear = parseInt(birthYear, 10) || currentYear;
  const isJunior = (currentYear - numericBirthYear) < 18;

  function closeAvatarModal() {
    setAvatarModalPlayer(null);
    setIsConfirmingAvatarRemoval(false);
    setAvatarRemovalError(null);
  }

  const filteredPlayers = players.filter((p) => {
    const matchesTeam =
      selectedTeamFilter === "all" || p.current_team_id === selectedTeamFilter;

    const fullSearch = `${p.first_name} ${p.last_name} ${p.jersey_number || ""} ${p.email || ""} ${p.parent_email || ""}`.toLowerCase();
    const matchesSearch = fullSearch.includes(searchQuery.toLowerCase());

    return matchesTeam && matchesSearch;
  }).sort((a, b) => {
    if (sortBy.startsWith("name")) {
      const result = `${a.last_name} ${a.first_name}`.localeCompare(
        `${b.last_name} ${b.first_name}`,
        "pl"
      );
      return sortBy === "name-desc" ? -result : result;
    }

    if (sortBy.startsWith("jersey")) {
      const aNumber = a.jersey_number ?? Number.MAX_SAFE_INTEGER;
      const bNumber = b.jersey_number ?? Number.MAX_SAFE_INTEGER;
      const result = aNumber - bNumber;
      return sortBy === "jersey-desc" ? -result : result;
    }

    const result = a.birth_year - b.birth_year;
    return sortBy === "birth-desc" ? -result : result;
  });

  // Upload zdjęcia w formularzu ręcznego dodawania
  async function handleAddModalAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("bucket", "avatars");
    formData.append("folder", "players");

    const res = await uploadImageAction(formData);
    if (res.success && res.url) {
      setAvatarUrl(res.url);
    } else {
      alert(res.error || "Nie udało się przesłać zdjęcia.");
    }
    setUploadingAvatar(false);
  }

  // Zapis ręcznie tworzonego gracza
  async function handleCreatePlayer(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!firstName.trim() || !lastName.trim()) return;
    if (!teamId) {
      setErrorMsg("Wybierz drużynę docelową.");
      return;
    }

    setIsSubmitting(true);
    const parsedJersey = jerseyNumber.trim() ? parseInt(jerseyNumber, 10) : null;
    const parsedYear = parseInt(birthYear, 10) || currentYear;
    
    const dayFormatted = birthDay.trim() ? String(parseInt(birthDay, 10)).padStart(2, "0") : "01";
    const constructedBirthDate = `${parsedYear}-${birthMonth}-${dayFormatted}`;

    const res = await createPlayerAction({
      firstName,
      lastName,
      jerseyNumber: parsedJersey,
      birthYear: parsedYear,
      birthDate: constructedBirthDate,
      avatarUrl: avatarUrl.trim() || undefined,
      currentTeamId: teamId || null,
      phone: phone.trim() || undefined,
      email: email.trim().toLowerCase() || undefined,
      parentName: parentName.trim() || undefined,
      parentPhone: parentPhone.trim() || undefined,
      parentEmail: parentEmail.trim().toLowerCase() || undefined,
    });

    if (res.success && res.playerId) {
      const selectedTeam = teams.find((t) => t.id === teamId);
      setPlayers((prev) => [
        {
          id: res.playerId!,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          jersey_number: parsedJersey,
          birth_year: parsedYear,
          birth_date: constructedBirthDate,
          avatar_url: avatarUrl.trim() || null,
          phone: phone.trim() || null,
          email: email.trim().toLowerCase() || null,
          parent_name: parentName.trim() || null,
          parent_phone: parentPhone.trim() || null,
          parent_email: parentEmail.trim().toLowerCase() || null,
          preferred_survey_recipient: isJunior ? "parent" : "player",
          is_active: true,
          current_team_id: teamId || null,
          teams: selectedTeam ? { id: selectedTeam.id, name: selectedTeam.name } : null,
        },
        ...prev,
      ]);

      setFirstName("");
      setLastName("");
      setJerseyNumber("");
      setBirthDay("");
      setAvatarUrl("");
      setPhone("");
      setEmail("");
      setParentName("");
      setParentPhone("");
      setParentEmail("");
      setIsAddModalOpen(false);
    } else {
      setErrorMsg(res.error || "Wystąpił błąd podczas dodawania zawodnika.");
    }
    setIsSubmitting(false);
  }

  // Bezpośredni upload zdjęcia dla klikniętego zawodnika
  async function handleDirectAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !avatarModalPlayer) return;

    setIsDirectUploading(true);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("bucket", "avatars");
    formData.append("folder", "players");

    const uploadRes = await uploadImageAction(formData);

    if (uploadRes.success && uploadRes.url) {
      const saveRes = await updatePlayerAvatarAction(avatarModalPlayer.id, uploadRes.url);

      if (saveRes.success) {
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === avatarModalPlayer.id ? { ...p, avatar_url: uploadRes.url } : p
          )
        );
        setAvatarModalPlayer((prev) =>
          prev ? { ...prev, avatar_url: uploadRes.url } : null
        );
      } else {
        alert(saveRes.error || "Nie udało się zapisać zdjęcia w bazie.");
      }
    } else {
      alert(uploadRes.error || "Błąd podczas wgrywania pliku.");
    }

    if (directFileInputRef.current) {
      directFileInputRef.current.value = "";
    }
    setIsDirectUploading(false);
  }

  // Usunięcie zdjęcia klikniętego zawodnika
  async function handleRemoveDirectAvatar() {
    if (!avatarModalPlayer || !avatarModalPlayer.avatar_url || isDirectUploading) return;

    setAvatarRemovalError(null);
    setIsDirectUploading(true);
    try {
      const res = await updatePlayerAvatarAction(avatarModalPlayer.id, null);

      if (res.success) {
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === avatarModalPlayer.id ? { ...p, avatar_url: null } : p
          )
        );
        setAvatarModalPlayer((prev) =>
          prev ? { ...prev, avatar_url: null } : null
        );
        setIsConfirmingAvatarRemoval(false);
      } else {
        setAvatarRemovalError(res.error || "Błąd podczas usuwania zdjęcia.");
      }
    } catch (error: unknown) {
      setAvatarRemovalError(
        error instanceof Error ? error.message : "Błąd podczas usuwania zdjęcia."
      );
    } finally {
      setIsDirectUploading(false);
    }
  }

  function openTransferDialog(player: PlayerItem) {
    const destinations = teams.filter(
      (team) => team.is_active && team.id !== player.current_team_id
    );
    setTransferPlayer(player);
    setTransferTeamId(destinations[0]?.id || "");
    setTransferError(null);
  }

  async function handleTransferPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!transferPlayer || !transferTeamId) return;

    setIsTransferring(true);
    setTransferError(null);
    const result = await transferPlayerToTeamAction(transferPlayer.id, transferTeamId);

    if (result.success) {
      const newTeam = teams.find((team) => team.id === transferTeamId);
      setPlayers((currentPlayers) =>
        currentPlayers.map((player) =>
          player.id === transferPlayer.id
            ? {
                ...player,
                current_team_id: transferTeamId,
                teams: newTeam ? { id: newTeam.id, name: newTeam.name } : null,
              }
            : player
        )
      );
      setTransferPlayer(null);
    } else {
      setTransferError(result.error || "Nie udało się przenieść zawodnika.");
    }

    setIsTransferring(false);
  }

  function openEditDialog(player: PlayerItem) {
    let month = "01";
    let day = "";
    if (player.birth_date) {
      const parts = player.birth_date.slice(0, 10).split("-");
      if (parts.length === 3) {
        month = parts[1];
        day = parts[2] === "01" ? "" : String(parseInt(parts[2], 10));
      }
    }

    setEditingPlayer(player);
    setEditFirstName(player.first_name);
    setEditLastName(player.last_name);
    setEditJerseyNumber(player.jersey_number ? String(player.jersey_number) : "");
    setEditBirthYear(String(player.birth_year));
    setEditBirthMonth(month);
    setEditBirthDay(day);
    setEditTeamId(player.current_team_id || "");
    setEditPhone(player.phone || "");
    setEditEmail(player.email || "");
    setEditParentName(player.parent_name || "");
    setEditParentPhone(player.parent_phone || "");
    setEditParentEmail(player.parent_email || "");
    setEditIsActive(player.is_active);
    setErrorMsg(null);
  }

  async function handleUpdatePlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlayer) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    const parsedJersey = editJerseyNumber.trim() ? parseInt(editJerseyNumber, 10) : null;
    const parsedYear = parseInt(editBirthYear, 10) || editingPlayer.birth_year;
    const dayFormatted = editBirthDay.trim()
      ? String(parseInt(editBirthDay, 10)).padStart(2, "0")
      : "01";
    const birthDate = `${parsedYear}-${editBirthMonth}-${dayFormatted}`;
    const editIsJunior = (currentYear - parsedYear) < 18;

    const result = await updatePlayerAction({
      playerId: editingPlayer.id,
      firstName: editFirstName,
      lastName: editLastName,
      jerseyNumber: parsedJersey,
      birthYear: parsedYear,
      birthDate,
      avatarUrl: editingPlayer.avatar_url || undefined,
      currentTeamId: editTeamId || null,
      phone: editIsJunior ? undefined : editPhone.trim() || undefined,
      email: editIsJunior ? undefined : editEmail.trim() || undefined,
      parentName: editIsJunior ? editParentName.trim() || undefined : undefined,
      parentPhone: editIsJunior ? editParentPhone.trim() || undefined : undefined,
      parentEmail: editIsJunior ? editParentEmail.trim() || undefined : undefined,
      isActive: editIsActive,
    });

    if (result.success) {
      const selectedTeam = teams.find((team) => team.id === editTeamId);
      setPlayers((current) =>
        current.map((player) =>
          player.id === editingPlayer.id
            ? {
                ...player,
                first_name: editFirstName.trim(),
                last_name: editLastName.trim(),
                jersey_number: parsedJersey,
                birth_year: parsedYear,
                birth_date: birthDate,
                current_team_id: editTeamId || null,
                teams: selectedTeam ? { id: selectedTeam.id, name: selectedTeam.name } : null,
                phone: editIsJunior ? null : editPhone.trim() || null,
                email: editIsJunior ? null : editEmail.trim().toLowerCase() || null,
                parent_name: editIsJunior ? editParentName.trim() || null : null,
                parent_phone: editIsJunior ? editParentPhone.trim() || null : null,
                parent_email: editIsJunior ? editParentEmail.trim().toLowerCase() || null : null,
                preferred_survey_recipient: editIsJunior ? "parent" : "player",
                is_active: editIsActive,
              }
            : player
        )
      );
      setEditingPlayer(null);
    } else {
      setErrorMsg(result.error || "Nie udało się zaktualizować zawodnika.");
    }
    setIsSubmitting(false);
  }

  async function handleDeletePlayer() {
    if (!deletingPlayer || isDeleting) return;
    setDeletePlayerError(null);
    setIsDeleting(true);
    try {
      const result = await deletePlayerAction(deletingPlayer.id);
      if (result.success) {
        setPlayers((current) =>
          current.map((player) =>
            player.id === deletingPlayer.id
              ? { ...player, is_active: false, current_team_id: null, teams: null }
              : player
          )
        );
        setDeletingPlayer(null);
      } else {
        setDeletePlayerError(result.error || "Nie udało się usunąć zawodnika.");
      }
    } catch (error: unknown) {
      setDeletePlayerError(
        error instanceof Error ? error.message : "Nie udało się usunąć zawodnika."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  function formatBirthDateDisplay(year: number, dateStr?: string | null) {
    if (!dateStr) return String(year);
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(year);
      const monthName = d.toLocaleString("pl-PL", { month: "long" });
      return `${year} (${monthName})`;
    } catch {
      return String(year);
    }
  }

  return (
    <div className="space-y-6 pb-16">
      {/* UKRYTE WEJŚCIE DLA BEZPOŚREDNIEGO UPLOADU ZDJĘCIA */}
      <input
  ref={directFileInputRef}
  type="file"
  accept="image/*, .png, .jpg, .jpeg, .webp, .svg"
  onChange={handleDirectAvatarUpload}
  className="hidden"
/>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b-2 border-foreground/15 pb-6">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
            Ewidencja Kadrowa Klubu
          </p>
          <h1 className="mt-1 font-heading text-4xl uppercase tracking-tight sm:text-5xl">
            Kartoteka Graczy
          </h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Baza zawodników, zdjęcia profilowe, numery na koszulkach oraz kontakty do opiekunów.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setWizardInitialText("");
              setIsWizardModalOpen(true);
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-foreground/20 bg-background px-4 text-xs font-heading uppercase tracking-wider font-bold transition hover:bg-muted active:scale-95 shadow-[2px_2px_0_0_var(--foreground)]"
          >
            <ListChecks className="size-4 text-primary" />
            <span>Kreator listy</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCsvModalOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-foreground/20 bg-background px-4 text-xs font-heading uppercase tracking-wider font-bold transition hover:bg-muted active:scale-95 shadow-[2px_2px_0_0_var(--foreground)]"
          >
            <FileSpreadsheet className="size-4 text-primary" />
            <span>Importuj z CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setIsAddModalOpen(true);
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl border-2 border-foreground bg-primary px-4 text-xs font-heading uppercase tracking-wider font-black text-primary-foreground transition active:scale-95 shadow-[3px_3px_0_0_var(--foreground)] shrink-0"
          >
            <UserPlus className="size-4 stroke-[3]" />
            <span>Dodaj gracza</span>
          </button>
        </div>
      </div>

      {/* FILTROWANIE */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-sm sm:grid-cols-4">
        <div className="relative flex items-center sm:col-span-2">
          <Search className="absolute left-3.5 size-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Szukaj po nazwisku, imieniu, numerze lub e-mailu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-11 w-full rounded-xl border-2 border-foreground/15 bg-background pl-10 pr-3 font-mono text-xs outline-none focus:border-foreground"
          />
        </div>

        <div>
          <select
            value={selectedTeamFilter}
            onChange={(e) => setSelectedTeamFilter(e.target.value)}
            className="h-11 w-full rounded-xl border-2 border-foreground/15 bg-background px-3 font-mono text-xs outline-none focus:border-foreground"
          >
            <option value="all">Wszystkie drużyny ({players.length})</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <ArrowUpDown className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted-foreground" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PlayerSort)}
            aria-label="Sortowanie zawodników"
            className="h-11 w-full rounded-xl border-2 border-foreground/15 bg-background pl-10 pr-3 font-mono text-xs outline-none focus:border-foreground"
          >
            <option value="name-asc">Nazwisko: A–Z</option>
            <option value="name-desc">Nazwisko: Z–A</option>
            <option value="jersey-asc">Numer: rosnąco</option>
            <option value="jersey-desc">Numer: malejąco</option>
            <option value="birth-asc">Rocznik: najstarszy</option>
            <option value="birth-desc">Rocznik: najmłodszy</option>
          </select>
        </div>
      </div>

      {/* KARTY ZAWODNIKÓW NA TELEFONIE */}
      <div className="md:hidden space-y-3">
        {filteredPlayers.length === 0 ? (
          <div className="rounded-2xl border-2 border-foreground/20 bg-card p-8 text-center font-mono text-xs text-muted-foreground">
            Brak zawodników spełniających kryteria.
          </div>
        ) : (
          filteredPlayers.map((player) => {
            const playerIsJunior = currentYear - player.birth_year < 18;
            const canTransfer = teams.some(
              (team) => team.is_active && team.id !== player.current_team_id
            );

            return (
              <div
                key={player.id}
                className="rounded-2xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <PlayerAvatarButton
                      player={player}
                      onClick={() => setAvatarModalPlayer(player)}
                      sizeClass="size-11"
                    />
                    <div className="min-w-0 space-y-1">
                      <button
                        type="button"
                        onClick={() => setAvatarModalPlayer(player)}
                        className="font-heading text-lg uppercase text-foreground hover:text-primary transition-colors text-left block leading-tight hover:underline underline-offset-2 cursor-pointer break-words"
                      >
                        {player.last_name} {player.first_name}
                      </button>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
                        <span className="font-bold text-primary font-heading text-sm">
                          {player.jersey_number ? `#${player.jersey_number}` : "—"}
                        </span>
                        <span className="text-muted-foreground">
                          {playerIsJunior ? "Junior" : "Senior"} · {player.birth_year}
                        </span>
                      </div>
                      <div>
                        {player.teams?.name ? (
                          <span className="inline-block rounded-md border border-foreground/15 bg-background px-2 py-0.5 font-mono text-[11px] font-bold text-foreground">
                            {player.teams.name}
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground italic">
                            Brak przydziału
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {player.is_active ? (
                      <span className="inline-block rounded bg-primary/10 border border-primary/30 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                        Aktywny
                      </span>
                    ) : (
                      <span className="inline-block rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                        Nieaktywny
                      </span>
                    )}
                    {player.is_active && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeletePlayerError(null);
                          setDeletingPlayer(player);
                        }}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/5 text-destructive transition hover:bg-destructive/15 cursor-pointer"
                        title="Usuń zawodnika"
                        aria-label={`Usuń zawodnika: ${player.first_name} ${player.last_name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="border-t border-border/60 pt-3 font-mono text-xs">
                  <PlayerContact player={player} isJunior={playerIsJunior} />
                </div>

                <div className="pt-1">
                  <PlayerActions
                    player={player}
                    canTransfer={canTransfer}
                    onTransfer={() => openTransferDialog(player)}
                    onEdit={() => openEditDialog(player)}
                    onDelete={() => {
                      setDeletePlayerError(null);
                      setDeletingPlayer(player);
                    }}
                    layout="card"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* TABELA ZAWODNIKÓW */}
      <div className="hidden md:block rounded-2xl border-2 border-foreground/20 bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b-2 border-foreground/15 bg-muted/60 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-4 w-16">Nr</th>
                <th className="p-4">Zawodnik</th>
                <th className="p-4">Urodzenie</th>
                <th className="p-4">Drużyna</th>
                <th className="p-4">Dane Kontaktowe</th>
                <th className="p-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/80">
              {filteredPlayers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted-foreground font-mono">
                    Brak zawodników spełniających kryteria.
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((player) => {
                  const playerIsJunior = (currentYear - player.birth_year) < 18;
                  const canTransfer = teams.some(
                    (team) => team.is_active && team.id !== player.current_team_id
                  );
                  return (
                    <tr key={player.id} className="hover:bg-muted/40 transition-colors">
                      <td className="p-4 font-bold text-primary font-heading text-base">
                        {player.jersey_number ? `#${player.jersey_number}` : "—"}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <PlayerAvatarButton
                            player={player}
                            onClick={() => setAvatarModalPlayer(player)}
                          />

                          {/* Klikalne nazwisko otwierające edycję zdjęcia */}
                          <div>
                            <button
                              type="button"
                              onClick={() => setAvatarModalPlayer(player)}
                              className="font-heading text-base uppercase text-foreground hover:text-primary transition-colors text-left block leading-tight hover:underline underline-offset-2 cursor-pointer"
                            >
                              {player.last_name} {player.first_name}
                            </button>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {playerIsJunior ? "Junior" : "Senior"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 font-semibold text-muted-foreground">
                        {formatBirthDateDisplay(player.birth_year, player.birth_date)}
                      </td>
                      <td className="p-4">
                        {player.teams?.name ? (
                          <span className="inline-block rounded-md border border-foreground/15 bg-background px-2.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
                            {player.teams.name}
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground italic">
                            Brak przydziału
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <PlayerContact player={player} isJunior={playerIsJunior} />
                      </td>
                      <td className="p-4 text-right">
                        <PlayerActions
                          player={player}
                          canTransfer={canTransfer}
                          onTransfer={() => openTransferDialog(player)}
                          onEdit={() => openEditDialog(player)}
                          onDelete={() => {
                            setDeletePlayerError(null);
                            setDeletingPlayer(player);
                          }}
                          layout="table"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {transferPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <form
            onSubmit={handleTransferPlayer}
            className="w-full max-w-md space-y-5 rounded-2xl border-2 border-foreground bg-card p-6 shadow-[5px_5px_0_0_var(--foreground)]"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                  Zmiana przynależności
                </p>
                <h3 className="font-heading text-2xl uppercase tracking-tight">Transfer zawodnika</h3>
              </div>
              <button
                type="button"
                onClick={() => setTransferPlayer(null)}
                disabled={isTransferring}
                aria-label="Zamknij okno transferu"
                className="rounded-full border p-1 transition hover:bg-muted disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-1">
              <p className="font-heading text-lg uppercase">
                {transferPlayer.last_name} {transferPlayer.first_name}
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                {transferPlayer.teams?.name || "Bez drużyny"} → wybierz nową drużynę
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Drużyna docelowa
              </span>
              <select
                value={transferTeamId}
                onChange={(event) => setTransferTeamId(event.target.value)}
                required
                disabled={isTransferring}
                className="h-11 w-full rounded-xl border-2 border-foreground/15 bg-background px-3 font-mono text-xs outline-none focus:border-foreground disabled:opacity-50"
              >
                {teams
                  .filter((team) => team.is_active && team.id !== transferPlayer.current_team_id)
                  .map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
              </select>
            </label>

            {transferError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-mono text-destructive">
                {transferError}
              </div>
            )}

            <div className="flex gap-2 border-t pt-4">
              <button
                type="button"
                onClick={() => setTransferPlayer(null)}
                disabled={isTransferring}
                className="h-11 flex-1 rounded-xl border-2 border-foreground/20 font-heading text-xs font-bold uppercase transition hover:bg-muted disabled:opacity-50"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={isTransferring || !transferTeamId}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] transition active:scale-95 disabled:opacity-50"
              >
                {isTransferring ? <Loader2 className="size-4 animate-spin" /> : <ArrowRightLeft className="size-4" />}
                {isTransferring ? "Przenoszenie..." : "Potwierdź transfer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-foreground bg-card p-6 shadow-[5px_5px_0_0_var(--foreground)] space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-heading text-2xl uppercase tracking-tight">Edytuj zawodnika</h3>
              <button type="button" onClick={() => setEditingPlayer(null)} className="rounded-full border p-1 hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-mono text-destructive">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleUpdatePlayer} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Imię</span>
                  <input required value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground" />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Nazwisko</span>
                  <input required value={editLastName} onChange={(e) => setEditLastName(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground" />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Rocznik</span>
                  <input type="number" required min={1980} max={currentYear} value={editBirthYear} onChange={(e) => setEditBirthYear(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2.5 font-mono text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Miesiąc</span>
                  <select value={editBirthMonth} onChange={(e) => setEditBirthMonth(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2 font-mono text-xs">
                    {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Dzień</span>
                  <input type="number" min={1} max={31} value={editBirthDay} onChange={(e) => setEditBirthDay(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2.5 font-mono text-sm" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Nr koszulki</span>
                  <input type="number" min={1} max={99} value={editJerseyNumber} onChange={(e) => setEditJerseyNumber(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-xs font-bold uppercase text-muted-foreground">Drużyna</span>
                  <select required value={editTeamId} onChange={(e) => setEditTeamId(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm">
                    {teams.filter((team) => team.is_active).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                  </select>
                </label>
              </div>

              {(currentYear - (parseInt(editBirthYear, 10) || editingPlayer.birth_year)) < 18 ? (
                <div className="rounded-xl border-2 border-primary/20 bg-primary/5 p-4 space-y-3">
                  <span className="font-mono text-xs font-bold uppercase text-primary">Dane opiekuna</span>
                  <input required placeholder="Imię i nazwisko rodzica" value={editParentName} onChange={(e) => setEditParentName(e.target.value)} className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs" />
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Telefon SOS" value={editParentPhone} onChange={(e) => setEditParentPhone(e.target.value)} className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs" />
                    <input required type="email" placeholder="E-mail rodzica" value={editParentEmail} onChange={(e) => setEditParentEmail(e.target.value)} className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <input required placeholder="Telefon zawodnika" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm" />
                  <input required type="email" placeholder="E-mail zawodnika" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm" />
                </div>
              )}

              <label className="flex items-center justify-between rounded-xl border border-foreground/15 p-3">
                <span className="font-mono text-xs font-bold uppercase">Zawodnik aktywny</span>
                <input type="checkbox" checked={editIsActive} onChange={(e) => setEditIsActive(e.target.checked)} className="size-4 accent-primary" />
              </label>

              <div className="flex gap-2 border-t pt-4">
                <button type="button" onClick={() => setEditingPlayer(null)} className="h-11 flex-1 rounded-xl border-2 border-foreground/20 font-heading text-xs font-bold uppercase">Anuluj</button>
                <button type="submit" disabled={isSubmitting} className="h-11 flex-1 rounded-xl border-2 border-foreground bg-primary text-primary-foreground font-heading text-xs font-bold uppercase disabled:opacity-50">
                  {isSubmitting ? "Zapisywanie..." : "Zapisz zmiany"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingPlayer && (
        <DeleteConfirmation
          title="Usuń zawodnika"
          description={(
            <p>
              Zawodnik <strong className="text-foreground">{deletingPlayer.first_name} {deletingPlayer.last_name}</strong> zostanie oznaczony jako nieaktywny i odpięty od drużyny. Historia pozostanie zachowana.
            </p>
          )}
          error={deletePlayerError}
          isProcessing={isDeleting}
          onCancel={() => setDeletingPlayer(null)}
          onConfirm={handleDeletePlayer}
        />
      )}

      {isConfirmingNewAvatarRemoval && (
        <DeleteConfirmation
          title="Usuń zdjęcie zawodnika"
          description={<p>Zdjęcie zostanie usunięte z formularza nowego zawodnika.</p>}
          onCancel={() => setIsConfirmingNewAvatarRemoval(false)}
          onConfirm={() => {
            setAvatarUrl("");
            setIsConfirmingNewAvatarRemoval(false);
          }}
        />
      )}

      {/* MODAL BEZPOŚREDNIEJ EDYCJI ZDJĘCIA GRACZA (PO KLIKNIĘCIU NA GRACZA) */}
      {avatarModalPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl border-2 border-foreground bg-card p-6 shadow-[5px_5px_0_0_var(--foreground)] space-y-5 text-center">
            <div className="flex items-center justify-between border-b pb-3">
              <span className="font-mono text-xs font-bold uppercase text-primary">Zdjęcie zawodnika</span>
              <button 
                type="button" 
                onClick={closeAvatarModal}
                className="rounded-full border p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Podgląd awatara */}
            <div className="space-y-3">
              <div 
                onClick={() => !isDirectUploading && directFileInputRef.current?.click()}
                className="group relative size-28 mx-auto rounded-full border-4 border-dashed border-foreground/30 bg-muted flex items-center justify-center cursor-pointer hover:border-foreground overflow-hidden transition shadow-sm"
                title="Kliknij, aby wybrać plik"
              >
                {avatarModalPlayer.avatar_url ? (
                  <Image
                    src={avatarModalPlayer.avatar_url}
                    alt="Awatar"
                    fill
                    sizes="112px"
                    className="size-full object-cover group-hover:opacity-75 transition-opacity"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-muted-foreground">
                    <Camera className="size-8 stroke-[1.5]" />
                    <span className="font-mono text-[9px] uppercase font-bold mt-1">Wybierz</span>
                  </div>
                )}

                {isDirectUploading && (
                  <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
                    <Loader2 className="size-7 text-primary animate-spin" />
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-heading text-xl uppercase tracking-tight">
                  {avatarModalPlayer.last_name} {avatarModalPlayer.first_name}
                </h4>
                <p className="font-mono text-xs text-muted-foreground mt-0.5">
                  {avatarModalPlayer.jersey_number ? `#${avatarModalPlayer.jersey_number} · ` : ""}
                  {avatarModalPlayer.teams?.name || "Brak drużyny"}
                </p>
              </div>
            </div>

            {/* Przyciski akcji */}
            <div className="pt-2 border-t border-border space-y-2">
              <button
                type="button"
                disabled={isDirectUploading}
                onClick={() => directFileInputRef.current?.click()}
                className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] active:scale-95 transition disabled:opacity-50"
              >
                {isDirectUploading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Zapisywanie...</span>
                  </>
                ) : (
                  <>
                    <Upload className="size-4" />
                    <span>{avatarModalPlayer.avatar_url ? "Zmień zdjęcie" : "Wgraj zdjęcie"}</span>
                  </>
                )}
              </button>

              {avatarModalPlayer.avatar_url && (
                <button
                  type="button"
                  disabled={isDirectUploading}
                  onClick={() => {
                    setAvatarRemovalError(null);
                    setIsConfirmingAvatarRemoval(true);
                  }}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive font-heading text-xs uppercase font-bold hover:bg-destructive/20 active:scale-95 transition disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" />
                  <span>Usuń bieżące zdjęcie</span>
                </button>
              )}

              <button
                type="button"
                onClick={closeAvatarModal}
                className="w-full h-10 rounded-xl border border-foreground/20 font-heading text-xs uppercase hover:bg-muted transition"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}

      {isConfirmingAvatarRemoval && avatarModalPlayer?.avatar_url && (
        <DeleteConfirmation
          title="Usuń zdjęcie zawodnika"
          description={(
            <p>
              Czy na pewno chcesz usunąć zdjęcie zawodnika{" "}
              <strong className="text-foreground">
                {avatarModalPlayer.first_name} {avatarModalPlayer.last_name}
              </strong>?
            </p>
          )}
          error={avatarRemovalError}
          isProcessing={isDirectUploading}
          onCancel={() => {
            setIsConfirmingAvatarRemoval(false);
            setAvatarRemovalError(null);
          }}
          onConfirm={handleRemoveDirectAvatar}
        />
      )}

      {/* MODAL TWORZENIA NOWEGO ZAWODNIKA */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-foreground bg-card p-6 shadow-[5px_5px_0_0_var(--foreground)] space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-heading text-2xl uppercase tracking-tight">Nowy Zawodnik</h3>
              <button type="button" onClick={() => setIsAddModalOpen(false)} className="rounded-full border p-1 hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-mono text-destructive flex items-center gap-2">
                <ShieldAlert className="size-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreatePlayer} className="space-y-4">
              {/* Wgrywanie zdjęcia przy ręcznym tworzeniu */}
              <div className="flex items-center gap-4 rounded-xl border border-foreground/15 bg-background p-3">
                <div 
                  onClick={() => addModalFileRef.current?.click()}
                  className="relative size-16 rounded-full border-2 border-dashed border-foreground/30 bg-muted/40 flex items-center justify-center overflow-hidden cursor-pointer hover:border-foreground shrink-0 transition"
                >
                  {avatarUrl ? (
                    <Image src={avatarUrl} alt="Awatar" fill sizes="64px" className="size-full object-cover" />
                  ) : (
                    <User className="size-7 text-muted-foreground" />
                  )}

                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-background/80 flex items-center justify-center">
                      <Loader2 className="size-5 text-primary animate-spin" />
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                 <input
  ref={addModalFileRef}
  type="file"
  accept="image/*, .png, .jpg, .jpeg, .webp, .svg"
  onChange={handleAddModalAvatarUpload}
  className="hidden"
/>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => addModalFileRef.current?.click()}
                      className="h-8 px-2.5 rounded-lg border border-foreground/20 bg-card font-heading text-xs uppercase font-bold hover:bg-muted transition"
                    >
                      {avatarUrl ? "Zmień zdjęcie" : "Wgraj zdjęcie"}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingNewAvatarRemoval(true)}
                        className="h-8 px-2 rounded-lg border border-destructive/30 text-destructive text-xs hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    Opcjonalne zdjęcie profilowe do kartoteki.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Imię</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground"
                  />
                </div>
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Nazwisko</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Rocznik</label>
                  <input
                    type="number"
                    required
                    min={1980}
                    max={currentYear}
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2.5 font-mono text-sm outline-none focus:border-foreground"
                  />
                </div>
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Miesiąc</label>
                  <select
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2 font-mono text-xs outline-none focus:border-foreground"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Dzień (opcjonalnie)</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    placeholder="1-31"
                    value={birthDay}
                    onChange={(e) => setBirthDay(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-2.5 font-mono text-sm outline-none focus:border-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Nr na koszulce</label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder="np. 10"
                    value={jerseyNumber}
                    onChange={(e) => setJerseyNumber(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground"
                  />
                </div>

                <div>
                  <label className="font-mono text-xs font-bold uppercase text-muted-foreground block mb-1">Drużyna docelowa</label>
                  <select
                    required
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value)}
                    className="h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 font-mono text-sm outline-none focus:border-foreground"
                  >
                    {teams.length === 0 && (
                      <option value="">Brak aktywnych drużyn</option>
                    )}
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {isJunior ? (
                <div className="rounded-xl border-2 border-primary/20 bg-primary/5 p-4 space-y-3">
                  <span className="font-mono text-xs font-bold uppercase text-primary block">
                    Dane kontaktowe opiekuna (Zawodnik niepełnoletni)
                  </span>

                  <div>
                    <label className="font-mono text-[10px] uppercase text-muted-foreground block mb-1">Imię i nazwisko rodzica</label>
                    <input
                      type="text"
                      required
                      placeholder="np. Piotr Kowalski"
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs outline-none focus:border-foreground"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-mono text-[10px] uppercase text-muted-foreground block mb-1">Telefon do rodzica</label>
                      <input
                        type="tel"
                        required
                        placeholder="500-100-200"
                        value={parentPhone}
                        onChange={(e) => setParentPhone(e.target.value)}
                        className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs outline-none focus:border-foreground"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-muted-foreground block mb-1">E-mail rodzica</label>
                      <input
                        type="email"
                        required
                        placeholder="rodzic@poczta.pl"
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs outline-none focus:border-foreground"
                      />
                    </div>
                  </div>

                  <div className="border-t border-primary/20 pt-2.5 space-y-2">
                    <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground block">
                      Dane bezpośrednie juniora (opcjonalnie):
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="tel"
                        placeholder="Telefon gracza (opcjonalnie)"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-8 w-full rounded-lg border border-foreground/20 bg-card px-2 font-mono text-[11px] outline-none focus:border-foreground"
                      />
                      <input
                        type="email"
                        placeholder="E-mail gracza (opcjonalnie)"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-8 w-full rounded-lg border border-foreground/20 bg-card px-2 font-mono text-[11px] outline-none focus:border-foreground"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-foreground/15 bg-muted/20 p-4 space-y-3">
                  <span className="font-mono text-xs font-bold uppercase text-foreground block">
                    Bezpośredni kontakt do zawodnika (Senior &ge; 18 lat)
                  </span>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-mono text-[10px] uppercase text-muted-foreground block mb-1">Telefon zawodnika</label>
                      <input
                        type="tel"
                        required
                        placeholder="600-700-800"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs outline-none focus:border-foreground"
                      />
                    </div>
                    <div>
                      <label className="font-mono text-[10px] uppercase text-muted-foreground block mb-1">E-mail zawodnika</label>
                      <input
                        type="email"
                        required
                        placeholder="zawodnik@forma.pl"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-9 w-full rounded-lg border border-foreground/20 bg-card px-2.5 font-mono text-xs outline-none focus:border-foreground"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="h-11 w-1/2 rounded-xl border-2 border-foreground/20 bg-background font-heading text-xs uppercase hover:bg-muted"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !teamId}
                  className="h-11 w-1/2 rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-50"
                >
                  {isSubmitting ? "Zapisuję..." : "Zapisz gracza"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CSV */}
      {isCsvModalOpen && (
        <CsvImporterModal
          teams={teams}
          onClose={() => setIsCsvModalOpen(false)}
          onSuccess={() => {
            setIsCsvModalOpen(false);
            window.location.reload();
          }}
        />
      )}

      {/* MODAL KREATORA LISTY */}
      {isWizardModalOpen && (
        <RosterWizardModal
          teams={teams}
          initialText={wizardInitialText}
          canUseAi={canUseAi}
          onClose={() => {
            setIsWizardModalOpen(false);
            setWizardInitialText("");
          }}
          onSuccess={() => {
            setIsWizardModalOpen(false);
            setWizardInitialText("");
            window.location.reload();
          }}
        />
      )}
    </div>
  );
}