<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import {
    cueDuration,
    sceneIdentity,
    tableCue,
    tableOutcome,
    type TableOutcome,
    visualChanges,
    type TableCue,
  } from '#lib/table3d/presentation.js';
  import { CardMotion } from '#lib/card-motion.js';
  import { preloadDeck } from '#lib/card-preload.js';
  import { CardSounds } from '#lib/card-sounds.js';
  import {
    CARD_LABEL_STORAGE_KEY,
    loadCardLabels,
    saveCardLabels,
  } from '#lib/card-label-settings.js';
  import {
    CARD_SOUND_STORAGE_KEY,
    CARD_VOLUME_STORAGE_KEY,
    loadCardVolume,
    loadCardSoundsMuted,
    saveCardSoundsMuted,
  } from '#lib/sound-settings.js';
  import VoiceControls from '#lib/components/VoiceControls.svelte';
  import InviteDialog from '#lib/components/InviteDialog.svelte';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    BookOpen,
    Check,
    Copy,
    Link2,
    Share2,
    LogOut,
    Eye,
    Wifi,
    WifiOff,
    MessageCircle,
    Smile,
    Speech,
    X,
    Volume2,
    VolumeX,
    Coins,
    Swords,
    Layers,
    Flame,
    TrendingUp,
    Hand,
    Flower2,
    Clock3,
    MoreHorizontal,
    List,
    Menu,
  } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import Card from '#lib/components/Card.svelte';
  import ChatPanel from '#lib/components/ChatPanel.svelte';
  import CantoHistory from '#lib/components/CantoHistory.svelte';
  import HandRecap from '#lib/components/HandRecap.svelte';
  import TableResult from './TableResult.svelte';
  import SeriesScore from './SeriesScore.svelte';
  import FeltTable from '#lib/components/FeltTable.svelte';
  import Table3D from '#lib/components/Table3D.svelte';
  import TableRenderSettings from '#lib/components/TableRenderSettings.svelte';
  import TableViewport from '#lib/components/TableViewport.svelte';
  import SeatSelector from '#lib/components/SeatSelector.svelte';
  import Wardrobe from '#lib/components/Wardrobe.svelte';
  import WaitingCharacters from '#lib/components/WaitingCharacters.svelte';
  import PrivoSummary from '#lib/components/PrivoSummary.svelte';
  import { signals } from '#lib/signal-options.js';
  import Hierarchy from '#lib/components/Hierarchy.svelte';
  import { api, ApiError, socketURL } from '#lib/api.js';
  import { displayNameError, focusField, focusAlert } from '#lib/form-validation.js';
  import { cardName, cardURL } from '#lib/cards.js';
  import { declarations, commandLabel } from '#lib/command-labels.js';
  import { CPUController, type CPUStatus } from '#lib/cpu/controller.js';
  import { MatchStream, type GameUpdateMessage, type SnapshotMessage } from '#lib/match-stream.js';
  import { ReconnectBackoff } from '#lib/reconnect.js';
  import type { HeadPose } from '#lib/table3d/camera.js';
  import {
    readTableMode,
    readTableQuality,
    saveTableSetting,
    tableModeKey,
    tableQualityKey,
    type QualitySetting,
    type TableMode,
  } from '#lib/table3d/preferences.js';
  import type {
    User,
    Snapshot,
    Command,
    CPUWork,
    HandRecap as Recap,
    GameEvent,
  } from '#lib/protocol.js';

  let { code }: { code: string } = $props();
  let snapshot = $state.raw<Snapshot | null>(null);
  let user = $state<User | null>(null);
  let name = $state('');
  let nameError = $state('');
  let nameRevision = 0;
  let connected = $state(false);
  let error = $state('');
  let cpuStatus = $state<CPUStatus>('idle');
  let cpuError = $state('');
  let busy = $state(false);
  let ready = $state(false);
  let copied = $state<'code' | 'invite' | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let inviteOpen = $state(false);
  let friendsOpen = $state(false);
  // An expired room clears the game snapshot. Keep the route back to its draw.
  let tournamentCode = $state('');
  const returnTo = $derived(
    tournamentCode ? (`/torneos?c=${encodeURIComponent(tournamentCode)}` as const) : '/',
  );
  let inviteTrigger: HTMLElement | null = null;
  let disconnectedAt = $state<number | null>(null);
  let hierarchyOpen = $state(false);
  let chatOpen = $state(false);
  let signalsOpen = $state(false);
  let declarationOpen = $state(false);
  let moreActionsOpen = $state(false);
  let detailsOpen = $state(false);
  let detailsToggle = $state<HTMLButtonElement | null>(null);
  let detailsPanel = $state<HTMLElement>();
  let tableToolbar = $state<HTMLElement>();
  let recapOpen = $state(false);
  let recapSelection = $state.raw<{
    recap: Recap;
    seats: { name: string }[];
    viewerSeat: number;
    events: GameEvent[];
  } | null>(null);
  let recapTrigger: HTMLElement | null = null;
  let leaveOpen = $state(false);
  let leaving = $state(false);
  let roomClosed = false;
  let roomUnavailable = $state(false);
  let updateRequired = $state(false);
  let updating = $state(false);
  let declaration = $state('');
  let bottom = $state<number | null>(null);
  let top = $state<number | null>(null);
  let stackMode = $state(false);
  let burnMode = $state(false);
  let cutPoint = $state(20);
  let submittedCut = $state<{ game: number; hand: number; point: number }>();
  let raise = $state<number | undefined>(2);
  let now = $state(Date.now());
  let offset = $state(0);
  let socket: WebSocket | undefined;
  const retry = new ReconnectBackoff();
  let connectionGeneration = 0;
  let disposed = false;
  let suspended = false;
  let stopPreloading: (() => void) | undefined;
  let gameSurface = $state<HTMLElement>();
  let handHeight = $state(0);
  let cardsMoving = $state(false);
  let tableMode = $state<TableMode>('classic');
  let tableQuality = $state<QualitySetting>('auto');
  let sceneReady = $state(false);
  let sceneFailed = $state(false);
  let sceneDealing = $state(false);
  let wardrobeOpen = $state(false);
  let sceneReset = $state(0);
  let classicCue = $state.raw<TableCue>();
  let cueTimer: ReturnType<typeof setTimeout> | undefined;

  function clearCue() {
    clearTimeout(cueTimer);
    classicCue = undefined;
  }

  function showCanto(previous: Snapshot | null, next: Snapshot) {
    if (
      !previous ||
      !connected ||
      document.hidden ||
      sceneReady ||
      sceneIdentity(previous) !== sceneIdentity(next) ||
      previous.state?.handNumber !== next.state?.handNumber
    ) {
      clearCue();
      return;
    }
    if (previous.events?.at(-1)?.id === next.events?.at(-1)?.id) return;
    const call = visualChanges(previous, next).findLast((action) => action.type === 'canto');
    if (call?.type !== 'canto') {
      if (['play', 'burn', 'stack'].includes(next.events?.at(-1)?.event.type ?? '')) clearCue();
      return;
    }
    clearCue();
    classicCue = tableCue(call, next);
    cardSounds.landed(call.sound, next, call.seat);
    cueTimer = setTimeout(clearCue, cueDuration * 1000);
  }
  // Announce a confirmed decision once, after the final Classic card
  // lands or the 3D queue reaches the corresponding action.
  let awaiting = $state.raw<{ frame: Snapshot; outcome: TableOutcome }>();
  let prize = $state.raw<TableOutcome>();
  let prizeTimer: ReturnType<typeof setTimeout> | undefined;

  function clearPrize() {
    clearTimeout(prizeTimer);
    awaiting = undefined;
    prize = undefined;
  }

  function stageOutcome(previous: Snapshot | null, next: Snapshot) {
    const before = previous?.state;
    const after = next.state;
    if (
      !previous ||
      !before ||
      !after ||
      document.hidden ||
      next.paused ||
      next.cpuPaused ||
      next.updating ||
      sceneIdentity(previous) !== sceneIdentity(next) ||
      before.handNumber !== after.handNumber
    ) {
      clearPrize();
      return;
    }
    if (before.phase === after.phase && before.round === after.round) {
      if (after.phase === 'playing' && (after.pending || before.turn !== after.turn)) clearPrize();
      return;
    }
    clearPrize();
    const outcome = tableOutcome(before, after);
    if (
      !outcome ||
      outcome.winner < 0 ||
      (after.phase === 'match_over' && after.lastHand?.reason === 'forfeit')
    )
      return;
    awaiting = { frame: next, outcome };
    // A renderer reset must never leave the final controls hidden.
    prizeTimer = setTimeout(clearPrize, 3000);
  }

  function revealOutcome(frame?: Snapshot) {
    if (!awaiting || awaiting.frame !== frame || !frame?.state || document.hidden) return;
    const outcome = awaiting.outcome;
    const trick = outcome.type === 'trick';
    const match = frame.state.phase === 'match_over';
    clearPrize();
    clearCue();
    prize = outcome;
    if (frame.seat >= 0 && outcome.winner === frame.seat % 2)
      cardSounds.landed(trick ? 'vuelta' : match ? 'partida' : 'mano');
    prizeTimer = setTimeout(clearPrize, trick ? 1550 : match ? 4100 : 2800);
  }

  let cardPicker = $state(false);
  let poseReady = false;
  let poseTimer: ReturnType<typeof setTimeout> | undefined;
  let poses = $state.raw<ReadonlyMap<number, HeadPose>>(new Map());
  const poseRecords = new SvelteMap<
    number,
    {
      userID: string;
      id: number;
      pose: HeadPose | null;
      expires: number;
    }
  >();
  const cardMotion = new CardMotion((moving) => {
    cardsMoving = moving;
    if (!moving && !sceneReady) revealOutcome(awaiting?.frame);
  });
  const cardSounds = new CardSounds();
  let cardsMuted = $state(false);
  let cardLabelsEnabled = $state(true);
  let hoveredCard = $state.raw<{
    element: HTMLImageElement;
    name: string;
    left: number;
    top: number;
  } | null>(null);

  function clearCardLabel() {
    hoveredCard = null;
  }

  function showCardLabel(event: PointerEvent) {
    const element =
      event.target instanceof Element
        ? event.target.closest<HTMLImageElement>('img[data-card-name]')
        : null;
    if (!cardLabelsEnabled || event.pointerType !== 'mouse' || !element) {
      clearCardLabel();
      return;
    }
    const bounds = element.getBoundingClientRect();
    hoveredCard = {
      element,
      name: element.dataset.cardName!,
      left: Math.max(72, Math.min(window.innerWidth - 72, bounds.left + bounds.width / 2)),
      top: Math.max(8, bounds.top + 8),
    };
  }

  function toggleCardLabels(enabled: boolean) {
    cardLabelsEnabled = enabled;
    saveCardLabels(enabled);
    clearCardLabel();
  }

  function toggleCardSounds() {
    cardsMuted = !cardsMuted;
    cardSounds.setMuted(cardsMuted);
    saveCardSoundsMuted(cardsMuted);
    if (!cardsMuted) cardSounds.unlock();
  }

  function syncCardSettings(event: StorageEvent) {
    if (event.key === CARD_SOUND_STORAGE_KEY || event.key === null) {
      cardsMuted = loadCardSoundsMuted();
      cardSounds.setMuted(cardsMuted);
    }
    if (event.key === CARD_VOLUME_STORAGE_KEY || event.key === null)
      cardSounds.setVolume(loadCardVolume());
    if (event.key === CARD_LABEL_STORAGE_KEY || event.key === null) {
      cardLabelsEnabled = loadCardLabels();
      clearCardLabel();
    }
    if (event.key === tableModeKey || event.key === null) setTableMode(readTableMode(), false);
    if (event.key === tableQualityKey || event.key === null)
      setTableQuality(readTableQuality(), false);
  }

  function setTableMode(mode: TableMode, persist = true) {
    if (tableMode === mode && !sceneFailed) return;
    clearPrize();
    cardSounds.stop();
    sceneReady = sceneFailed = sceneDealing = false;
    tableMode = mode;
    cardPicker = false;
    if (mode === 'classic') clearPoses();
    updateDeckPreload(snapshot);
    if (persist) saveTableSetting(tableModeKey, mode);
  }

  function setTableQuality(quality: QualitySetting, persist = true) {
    if (tableQuality === quality) return;
    cardSounds.stop();
    sceneFailed = false;
    tableQuality = quality;
    updateDeckPreload(snapshot);
    if (persist) saveTableSetting(tableQualityKey, quality);
  }

  function sceneLoaded() {
    clearPrize();
    clearCue();
    cardMotion.cancel();
    cardSounds.stop();
    clearCardLabel();
    sceneReady = true;
  }

  function sceneUnavailable() {
    clearPrize();
    cardSounds.stop();
    sceneReady = sceneDealing = false;
    sceneFailed = true;
    updateDeckPreload(snapshot);
    clearPoses();
  }

  function updateDeckPreload(current: Snapshot | null) {
    if (
      current &&
      current.state?.phase !== 'match_over' &&
      (tableMode === 'classic' || sceneFailed)
    ) {
      stopPreloading ??= preloadDeck();
    } else if (stopPreloading) {
      stopPreloading();
      stopPreloading = undefined;
    }
  }

  function sendPose(pose: HeadPose | null) {
    if (!poseReady || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 2048) return;
    if (pose && (!sceneReady || !connected || updating || spectator)) return;
    if (snapshot && snapshot.seat >= 0) socket.send(JSON.stringify({ pose }));
  }

  function clearPoses() {
    poseRecords.clear();
    clearTimeout(poseTimer);
    poses = new Map();
  }

  function refreshPoses() {
    const now = performance.now();
    let earliest = Infinity;
    const active = new SvelteMap<number, HeadPose>();
    for (const [seat, record] of poseRecords) {
      if (!record.pose || record.expires <= now) continue;
      active.set(seat, record.pose);
      earliest = Math.min(earliest, record.expires);
    }
    poses = active;
    clearTimeout(poseTimer);
    if (Number.isFinite(earliest))
      poseTimer = setTimeout(refreshPoses, Math.max(1, earliest - now));
  }

  function receivePose(payload: {
    seat?: unknown;
    id?: unknown;
    userID?: unknown;
    gameNumber?: unknown;
    pose?: unknown;
  }) {
    const { seat, id, userID, pose } = payload;
    if (
      !snapshot ||
      !sceneReady ||
      typeof seat !== 'number' ||
      !Number.isInteger(seat) ||
      seat < 0 ||
      seat >= snapshot.seats.length ||
      payload.gameNumber !== (snapshot.gameNumber ?? 1) ||
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      typeof userID !== 'string' ||
      !userID ||
      snapshot.seats[seat].id !== userID
    )
      return;
    const last = poseRecords.get(seat);
    if (last?.userID === userID && id <= last.id) return;
    if (
      pose !== null &&
      (!pose ||
        typeof pose !== 'object' ||
        !('yaw' in pose) ||
        !('pitch' in pose) ||
        typeof pose.yaw !== 'number' ||
        typeof pose.pitch !== 'number' ||
        !Number.isInteger(pose.yaw) ||
        !Number.isInteger(pose.pitch) ||
        Math.abs(pose.yaw) > 100 ||
        Math.abs(pose.pitch) > 100)
    )
      return;
    poseRecords.set(seat, {
      id,
      userID,
      pose: pose as HeadPose | null,
      expires: performance.now() + 1000,
    });
    refreshPoses();
  }
  const cpu = new CPUController(
    (seat, revision, command, decision) => {
      if (!disposed && !suspended && socket?.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            input: {
              id: crypto.randomUUID(),
              cpuSeat: seat,
              revision,
              command,
              cpuKind: decision?.kind,
              cpuToken: decision?.token,
              signal: decision?.signal,
              memoryHand: decision?.memoryHand,
              memoryCursor: decision?.memoryCursor,
            },
          }),
        );
      }
    },
    (status, message) => {
      cpuStatus = status;
      cpuError = message ?? '';
    },
    () => (sceneReady ? sceneDealing : cardMotion.moving),
    (request) => {
      if (!disposed && !suspended && socket?.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            input: {
              id: crypto.randomUUID(),
              cpuSeat: request.seat,
              cpuKind: 'memory',
              cpuToken: request.token,
              memoryHand: request.memoryHand,
              memoryCursor: request.memoryCursor,
            },
          }),
        );
      }
    },
  );
  let game = $derived(snapshot?.state);
  function declarationAvailable(value: string, state: Snapshot['state'] | undefined) {
    if (!value) return true;
    if (!state || state.phase !== 'playing') return false;
    return state.legal.some((command) => command.declaration === value);
  }
  let spectator = $derived((snapshot?.seat ?? -1) < 0);
  let showCardPicker = $derived(sceneReady && !!game?.hand.length);
  let myTurn = $derived(
    connected &&
      !updating &&
      !spectator &&
      game?.turn === snapshot?.seat &&
      game?.phase === 'playing' &&
      !game?.pending,
  );
  let showDeclaration = $derived(
    !spectator &&
      game?.phase === 'playing' &&
      game.pending?.kind !== 'privo' &&
      (!game.pending || game.legal.length > 0 || !!declaration),
  );
  let seconds = $derived(
    snapshot?.deadline && !snapshot.deadline.startsWith('0001')
      ? Math.max(0, Math.ceil((Date.parse(snapshot.deadline) - now - offset) / 1000))
      : 0,
  );
  // One quiet cue when the clock turns urgent, only for a player who
  // can act. Crossing the threshold avoids beeping on join or reconnect.
  let warnedDeadline = '';
  function updateClock() {
    const prior = seconds;
    now = Date.now();
    if (
      prior !== 11 ||
      seconds !== 10 ||
      !snapshot ||
      !game ||
      warnedDeadline === snapshot.deadline
    )
      return;
    warnedDeadline = snapshot.deadline;
    if (
      spectator ||
      !connected ||
      busy ||
      updating ||
      snapshot.cpuPaused ||
      snapshot.paused ||
      sceneDealing ||
      cardsMoving ||
      document.hidden
    )
      return;
    const cutting = game.phase === 'cutting' && game.turn === snapshot.seat;
    if (myTurn || cutting || replying) cardSounds.landed('clock');
  }

  let stacking = $derived(!burnMode && (stackMode || game?.mandatoryStack === true));
  let canStack = $derived(game?.legal.some((command) => command.type === 'stack') ?? false);
  let canBurn = $derived(game?.legal.some((command) => command.type === 'burn') ?? false);
  let callActions = $derived(
    game?.legal.filter(
      (command) =>
        command.type === 'call' &&
        (command.kind === 'flor' || (command.declaration ?? '') === declaration),
    ) ?? [],
  );
  // This reply declares flor itself. Use one legal variant regardless of the
  // selector, including when older servers only offer an undecorated reply.
  let florBlockAction = $derived(
    game?.legal.find((command) => command.type === 'respond' && command.kind === 'flowers_no'),
  );
  let responseActions = $derived(
    game?.legal.filter(
      (command) =>
        command.type === 'respond' &&
        (command.kind === 'flowers_no'
          ? command === florBlockAction
          : game.pending?.kind === 'privo' ||
            (game.pending?.kind === 'flor' && command.kind === 'decline') ||
            (command.declaration ?? '') === declaration),
    ) ?? [],
  );
  let availableActions = $derived(
    game?.pending ? [...responseActions, ...callActions] : callActions,
  );
  let primaryActions = $derived.by(() => {
    if (game?.pending) {
      return availableActions.filter((command) =>
        ['accept', 'decline', 'present_flor', 'flowers_no'].includes(command.kind ?? ''),
      );
    }
    const truco = callActions.find((command) => command.kind === 'truco');
    const envido = callActions.find((command) => command.kind === 'envido');
    const commonCalls = [truco, envido].filter((command) => command !== undefined);
    return commonCalls.length ? commonCalls : callActions.slice(0, 2);
  });
  let moreActions = $derived(
    availableActions.filter((command) => !primaryActions.includes(command)),
  );
  // Keep the dialog reachable even when the previous amount is no longer legal.
  let raiseAmounts = $derived(
    game?.pending && game.pending.kind !== 'truco'
      ? responseActions.flatMap((command) =>
          command.kind === 'raise' && command.amount ? [command.amount] : [],
        )
      : [],
  );
  let dialogActions = $derived(
    moreActions.filter(
      (command) => !raiseAmounts.length || command.kind !== 'raise' || command.amount === raise,
    ),
  );

  function openMoreActions() {
    if (raiseAmounts.length && !raiseAmounts.includes(raise ?? 0)) {
      raise = raiseAmounts.includes(2) ? 2 : Math.min(...raiseAmounts);
    }
    moreActionsOpen = true;
  }

  let replying = $derived(!!game?.pending && responseActions.length > 0);
  let cardChoice = $derived(burnMode || (stacking && canStack));
  let prompt = $derived.by(() => {
    if (!game || game.phase !== 'playing' || spectator) return '';
    if (game.pending) {
      if (!replying) return 'Esperando respuesta';
      if (game.pending.kind === 'privo') return 'Tu respuesta';
      return game.pending.value === 100
        ? 'Vale partida'
        : 'En juego · ' + game.pending.value + ' piedras';
    }
    if (myTurn) return cardChoice ? '' : 'Elige una carta';
    return 'Juega ' + seatName(game.turn);
  });

  function connectionError(status: number | undefined, message: string) {
    if (status !== 401 && status !== 404) return false;
    updating = false;
    error = message;
    if (status === 401) user = null;
    else {
      roomUnavailable = true;
      snapshot = null;
    }
    return true;
  }

  function scheduleReconnect(minimumDelay = 0) {
    if (
      disposed ||
      suspended ||
      roomClosed ||
      roomUnavailable ||
      updateRequired ||
      !user ||
      !navigator.onLine
    )
      return;
    retry.schedule(connect, minimumDelay);
  }

  function offline() {
    retry.cancel();
    disconnectedAt ??= Date.now();
    connected = false;
    socket?.close();
  }

  function online() {
    retry.cancel();
    connect();
  }

  function releaseConnection() {
    sendPose(null);
    poseReady = false;
    clearPoses();
    sceneReset++;
    retry.cancel();
    cpu.stop();
    clearPrize();
    cardMotion.cancel();
    cardSounds.stop();
    connected = false;
    busy = false;
    const current = socket;
    socket = undefined;
    ++connectionGeneration;
    if (!current) return;
    const disconnect = () => {
      try {
        if (current.readyState === WebSocket.OPEN)
          current.send(JSON.stringify({ disconnect: true }));
      } catch {
        // A concurrent transport failure can race navigation; close remains the fallback.
      }
      current.close();
    };
    // A pending handshake can finish after teardown if transport closure is delayed.
    if (current.readyState === WebSocket.CONNECTING)
      current.addEventListener('open', disconnect, { once: true });
    disconnect();
  }

  function pagehide() {
    suspended = true;
    releaseConnection();
  }

  function pageshow(event: PageTransitionEvent) {
    if (!event.persisted || disposed || !suspended) return;
    suspended = false;
    connect();
  }

  function connect() {
    if (
      disposed ||
      suspended ||
      roomClosed ||
      updateRequired ||
      roomUnavailable ||
      !user ||
      !navigator.onLine ||
      socket?.readyState === WebSocket.OPEN ||
      socket?.readyState === WebSocket.CONNECTING
    )
      return;
    retry.cancel();
    const generation = ++connectionGeneration;
    const url = new URL(socketURL(code));
    url.searchParams.set('transport', '2');
    url.searchParams.set('cpuProtocol', '2');
    url.searchParams.set('pose', '1');
    if (import.meta.env.VITE_CPU_ML_ENABLED === 'true') url.searchParams.set('cpuMemory', '1');
    const current = new WebSocket(url);
    socket = current;
    const stream = new MatchStream();
    let receivedMessage = false;
    let resyncPending = false;
    let retryAfter = 0;
    const active = () => !disposed && !suspended && generation === connectionGeneration;
    const resync = () => {
      connected = false;
      busy = false;
      cpu.stop();
      if (!resyncPending && current.readyState === WebSocket.OPEN) {
        clearPoses();
        sceneReset++;
        resyncPending = true;
        current.send(JSON.stringify({ resync: true }));
      }
    };
    current.onmessage = (event) => {
      if (!active()) return;
      receivedMessage = true;
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'snapshot' || payload.type === 'game_update') {
          const incoming = stream.receive(payload as SnapshotMessage | GameUpdateMessage);
          if (!incoming) {
            resync();
            return;
          }
          if (resyncPending && payload.type !== 'snapshot') return;
          if (payload.type === 'snapshot' && (resyncPending || !connected)) sceneReset++;
          const joining = resyncPending || !connected;
          resyncPending = false;
          if (incoming.state && !['1', '2'].includes(incoming.state.version)) {
            updating = false;
            updateRequired = true;
            error = 'Actualiza la página para usar la nueva versión del juego.';
            socket?.close();
            return;
          }
          if (!connected) error = '';
          updating = incoming.updating === true;
          if (updating) error = '';
          updateDeckPreload(incoming);
          if (incoming.state?.revision !== snapshot?.state?.revision) {
            clearCardLabel();
            moreActionsOpen = false;
            bottom = null;
            top = null;
            stackMode = false;
            burnMode = false;
          }
          if (incoming.state?.pending?.kind === 'privo') {
            declaration = '';
            declarationOpen = false;
          }
          const animateCards =
            gameSurface && !sceneReady
              ? cardMotion.prepare(gameSurface, connected ? snapshot : null, incoming)
              : undefined;
          if (!sceneReady || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            cardSounds.update(joining ? null : snapshot, incoming);
          }
          if ((snapshot?.gameNumber ?? 1) !== (incoming.gameNumber ?? 1)) clearPoses();
          let changedOccupancy = false;
          for (const [seat, record] of poseRecords) {
            if (incoming.seats[seat]?.id !== record.userID) {
              poseRecords.delete(seat);
              changedOccupancy = true;
            }
          }
          if (changedOccupancy) refreshPoses();
          showCanto(joining ? null : snapshot, incoming);
          stageOutcome(joining ? null : snapshot, incoming);
          snapshot = incoming;
          tournamentCode = incoming.tournament ?? '';
          if (incoming.state) friendsOpen = false;
          if (incoming.config.players !== 4) signalsOpen = false;
          void tick().then(() => {
            if (
              active() &&
              snapshot?.state?.revision === incoming.state?.revision &&
              snapshot?.seat === incoming.seat &&
              snapshot?.perspective === incoming.perspective
            ) {
              animateCards?.();
              if (!sceneReady && !cardMotion.moving) revealOutcome(incoming);
            }
          });
          if (!declarationAvailable(declaration, incoming.state)) {
            declaration = '';
          }
          const receivedAt = Date.now();
          now = receivedAt;
          offset = Date.parse(incoming.serverTime) - receivedAt;
          connected = true;
          disconnectedAt = null;
          retry.connected();
          busy = false;
          cpu.update(updating ? undefined : (payload.cpu as CPUWork | undefined));
          if (leaving && (incoming.seat < 0 || incoming.state?.phase === 'match_over')) {
            void goto(resolve(returnTo));
          }
        } else if (payload.type === 'pose_ready') {
          poseReady = true;
        } else if (payload.type === 'pose') {
          receivePose(payload);
        } else if (payload.type === 'room_closed') {
          roomClosed = true;
          void goto(resolve(returnTo));
        } else if (payload.type === 'error') {
          // Keep the existing deployment notice through temporary admission
          // failures while the server restarts, just like failed HTTP retries.
          if (!updating || !(payload.status === 429 || payload.status >= 500))
            error = payload.error;
          busy = false;
          leaving = false;
          if (Number.isFinite(payload.retryAfterMs)) retryAfter = Math.max(0, payload.retryAfterMs);
          if (connectionError(payload.status, payload.error)) current.close();
        }
      } catch {
        error = 'No pudimos leer el estado de la mesa.';
        resync();
      }
    };
    current.onclose = () => {
      if (!active()) return;
      poseReady = false;
      clearPoses();
      sceneReset++;
      clearPrize();
      cardMotion.cancel();
      cardSounds.stop();
      cpu.stop();
      connected = false;
      disconnectedAt ??= Date.now();
      busy = false;
      if (!receivedMessage && navigator.onLine && !roomClosed && !updateRequired) {
        // Older servers reject a failed handshake before sending typed errors.
        // Diagnose only that failure; healthy connections need no snapshot GET.
        void api<Snapshot>(`/matches/${code}`)
          .catch((cause) => {
            if (!active()) return;
            if (cause instanceof ApiError && connectionError(cause.status, cause.message)) return;
            if (!updating)
              error = cause instanceof Error ? cause.message : 'No pudimos conectar con la mesa.';
          })
          .finally(() => {
            if (active()) scheduleReconnect(retryAfter);
          });
      } else scheduleReconnect(retryAfter);
    };
    current.onerror = () => {
      if (active()) connected = false;
    };
  }
  async function loadSession() {
    error = '';
    try {
      const value = await api<User | null>('/session');
      if (disposed) return;
      user = value;
      ready = true;
      if (user) connect();
    } catch {
      if (!disposed) error = 'No pudimos comprobar tu sesión.';
    }
  }

  onMount(() => {
    cardLabelsEnabled = loadCardLabels();
    tableMode = readTableMode();
    tableQuality = readTableQuality();
    cardsMuted = loadCardSoundsMuted();
    cardSounds.setMuted(cardsMuted);
    cardSounds.setVolume(loadCardVolume());
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    const stopMotion = () => {
      cardMotion.cancel();
      cardSounds.stop();
    };
    motionPreference.addEventListener('change', stopMotion);
    void loadSession();
    const timer = setInterval(updateClock, 250);
    return () => {
      disposed = true;
      releaseConnection();
      stopPreloading?.();
      cardMotion.cancel();
      cardSounds.close();
      motionPreference.removeEventListener('change', stopMotion);
      clearInterval(timer);
      clearTimeout(copyTimer);
      clearPrize();
      clearCue();
    };
  });
  async function enter(seat?: number) {
    nameError = user ? '' : displayNameError(name);
    if (nameError) {
      await focusField('table-name');
      return;
    }
    busy = true;
    error = '';
    const revision = nameRevision;
    try {
      if (!user) {
        try {
          user = await api<User>('/guest', { name });
        } catch (cause) {
          if (revision !== nameRevision) return;
          if (cause instanceof ApiError && cause.status === 400) {
            nameError = cause.message;
            await focusField('table-name');
            return;
          }
          throw cause;
        }
      }
      if (seat !== undefined)
        await api(`/matches/${code}/join`, { seat, ranked: snapshot?.options?.ranked });
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ perspective: 0 }));
      } else connect();
    } catch (e) {
      if (revision === nameRevision)
        error = e instanceof Error ? e.message : 'No pudimos entrar a la mesa.';
    } finally {
      busy = false;
    }
  }
  function send(command: Command) {
    if (!connected || busy || !socket || (updating && command.type !== 'leave')) return;
    if (
      command.declaration &&
      ['play', 'stack', 'burn'].includes(command.type) &&
      !game?.legal.some(
        (legal) =>
          legal.type === command.type &&
          legal.declaration === command.declaration &&
          (legal.card ?? 0) === (command.card ?? 0) &&
          (legal.top ?? 0) === (command.top ?? 0),
      )
    ) {
      error = 'Cambia la declaración antes de jugar esa carta.';
      return;
    }
    error = '';
    busy = true;
    socket.send(
      JSON.stringify({
        input: { id: crypto.randomUUID(), revision: game?.revision ?? 0, command },
      }),
    );
    if (command.type === 'cut' && command.cut && game) {
      submittedCut = { game: snapshot?.gameNumber ?? 1, hand: game.handNumber, point: command.cut };
    }
    declaration = '';
  }
  function play(index: number) {
    if (burnMode) {
      send({ type: 'burn', card: index, declaration });
    } else if (stacking) {
      cardSounds.landed('select');
      if (bottom === index) {
        bottom = top = null;
      } else if (bottom === null) {
        bottom = index;
      } else if (top === index) {
        top = null;
      } else {
        top = index;
      }
    } else send({ type: 'play', card: index, declaration });
  }

  function pickCard(index: number) {
    if (!myTurn || busy || !game?.hand.some((card) => card.index === index && !card.used)) return;
    play(index);
  }
  function sendChat(message: string) {
    if (!message.trim() || !connected || !socket) return;
    socket.send(
      JSON.stringify({
        input: { id: crypto.randomUUID(), chat: message, command: { type: '' } },
      }),
    );
  }
  function signal(kind: string) {
    if (connected && socket && game?.config.players === 4 && game.phase === 'playing' && !spectator)
      socket.send(
        JSON.stringify({ input: { id: crypto.randomUUID(), signal: kind, command: { type: '' } } }),
      );
  }
  function perspective(seat: number) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ perspective: seat }));
  }
  function invite(event?: MouseEvent) {
    inviteTrigger =
      event?.currentTarget instanceof HTMLElement
        ? event.currentTarget
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    inviteOpen = true;
  }
  function closeInvite() {
    inviteOpen = false;
    void tick().then(() => inviteTrigger?.focus());
  }
  function showRecap(event?: MouseEvent) {
    if (!snapshot?.state?.lastHand) return;
    recapTrigger = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    // A new hand can start while the dialog is open. Keep the selected public
    // result, names and perspective together until the player closes it.
    recapSelection = {
      recap: structuredClone(snapshot.state.lastHand),
      seats: snapshot.seats.map(({ name }) => ({ name })),
      viewerSeat: snapshot.seat,
      events: structuredClone(snapshot.cantoHistory ?? snapshot.events ?? []),
    };
    recapOpen = true;
  }
  function restoreRecapFocus(event: Event) {
    event.preventDefault();
    void tick().then(() => {
      if (recapTrigger?.isConnected && recapTrigger.getClientRects().length) recapTrigger.focus();
      else detailsToggle?.focus();
    });
  }
  function closeDetails(restoreFocus: boolean) {
    detailsOpen = false;
    if (restoreFocus) void tick().then(() => detailsToggle?.focus({ preventScroll: true }));
  }
  function toggleDetails() {
    if (detailsOpen) {
      closeDetails(true);
      return;
    }
    detailsOpen = true;
    if (sceneReady)
      void tick().then(() => {
        if (!detailsOpen || !detailsPanel) return;
        detailsPanel.scrollTop = 0;
        detailsPanel.focus({ preventScroll: true });
      });
  }
  function overlayOpen() {
    return (
      recapOpen ||
      inviteOpen ||
      friendsOpen ||
      hierarchyOpen ||
      leaveOpen ||
      signalsOpen ||
      declarationOpen ||
      moreActionsOpen
    );
  }
  function dismissDetails(event: PointerEvent) {
    if (!sceneReady || !detailsOpen || overlayOpen() || !(event.target instanceof Node)) return;
    if (!detailsPanel?.contains(event.target) && !tableToolbar?.contains(event.target))
      closeDetails(false);
  }
  async function copy(part: 'code' | 'invite') {
    try {
      await navigator.clipboard.writeText(
        part === 'code' ? code : `${window.location.origin}/mesa/${code}`,
      );
      copied = part;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copied = null), 2500);
    } catch {
      error = `Comparte este código: ${code}`;
    }
  }
  function actionKey(command: Command) {
    return [command.type, command.kind, command.amount, command.mode].join(':');
  }
  function cantoDisabled(command: Command) {
    return (
      !connected ||
      updating ||
      busy ||
      (declaration !== '' &&
        declaration !== 'a_ley' &&
        command.kind === 'ley_envido' &&
        !command.mode)
    );
  }
  function seatName(seat: number) {
    return snapshot?.seats[seat]?.name || 'Esperando…';
  }
  async function leave() {
    if (spectator || game?.phase === 'match_over') {
      await goto(resolve(returnTo));
      return;
    }
    leaving = true;
    send({ type: 'leave' });
    leaveOpen = false;
  }
</script>

{#snippet promptLine()}
  {#if prompt}
    <div class={['action-prompt', { replying, playing: myTurn }]}>
      {#if replying}<Coins size={16} aria-hidden="true" />
      {:else if myTurn}<Hand size={16} aria-hidden="true" />
      {:else}<Clock3 size={15} aria-hidden="true" />{/if}
      <span>{prompt}</span>
    </div>
  {/if}
{/snippet}

{#snippet actionMark(command: Command)}
  {#if command.kind === 'truco'}<Swords size={17} aria-hidden="true" />
  {:else if command.kind === 'accept'}<Check size={17} aria-hidden="true" />
  {:else if command.kind === 'decline'}<X size={16} aria-hidden="true" />
  {:else if command.kind === 'raise' || command.kind === 'falta'}<TrendingUp
      size={17}
      aria-hidden="true"
    />
  {:else if command.kind?.includes('flor') || command.kind === 'flowers_no'}<Flower2
      size={16}
      aria-hidden="true"
    />
  {:else}<Coins size={16} aria-hidden="true" />{/if}
{/snippet}

{#snippet roomCode()}
  <Button
    class="copy-room-code"
    variant="outline"
    aria-label={`Copiar código de la mesa ${code}`}
    onclick={() => copy('code')}
  >
    <span class="room-identity">
      <span>Mesa</span>
      <strong>{code}</strong>
    </span>
    {#if copied === 'code'}<Check size={16} aria-hidden="true" />{:else}<Copy
        size={16}
        aria-hidden="true"
      />{/if}
  </Button>
{/snippet}

<svelte:window
  onpagehide={pagehide}
  onpageshow={pageshow}
  ononline={online}
  onoffline={offline}
  onresize={() => {
    cardMotion.cancel();
    clearCardLabel();
  }}
  onpointermove={showCardLabel}
  onpointerout={(event) => {
    if (event.target === hoveredCard?.element) clearCardLabel();
  }}
  onblur={clearCardLabel}
  onscroll={clearCardLabel}
  onpointerup={() => cardSounds.unlock()}
  onkeydown={(event) => {
    cardSounds.unlock();
    if (event.key === 'Escape') {
      if (event.defaultPrevented || overlayOpen()) return;
      if (detailsOpen) {
        event.preventDefault();
        closeDetails(true);
      }
      clearCardLabel();
    }
  }}
  onstorage={syncCardSettings}
/>
<svelte:document
  onpointerdown={dismissDetails}
  onvisibilitychange={() => {
    clearCardLabel();
    if (document.hidden) clearPrize();
    cardMotion.cancel();
    if (document.hidden) {
      cardSounds.stop();
      clearCue();
    }
  }}
/>

<svelte:head>
  <title>Mesa {code} — Retruco</title>
  <meta name="robots" content="noindex,nofollow" />
</svelte:head>
<div
  class={[
    'match-page',
    { 'active-match': !!game, 'details-open': detailsOpen, 'immersive-view': sceneReady },
  ]}
  style:--table-caption-bottom={sceneReady && handHeight
    ? `calc(var(--view-bottom) + ${handHeight + 8}px)`
    : undefined}
>
  <header class="match-header">
    <a href={resolve(returnTo)} class="brand">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    {#if sceneReady}
      <div class="table-toolbar" bind:this={tableToolbar}>
        <div class="toolbar-room-code">{@render roomCode()}</div>
        <Button
          class="room-details-toggle"
          variant="outline"
          aria-label="Detalles de la partida"
          aria-expanded={detailsOpen}
          aria-controls="match-details"
          bind:ref={detailsToggle}
          onclick={toggleDetails}
        >
          {#if detailsOpen}<X size={16} aria-hidden="true" />{:else}<Menu
              size={16}
              aria-hidden="true"
            />{/if}
          Detalles
        </Button>
      </div>
    {:else}
      <div class="row">
        <span class="room-code">{code}</span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Copiar invitación"
          onclick={() => copy('invite')}
        >
          <Copy />
        </Button><Button
          variant="ghost"
          size="icon"
          aria-label="Compartir invitación"
          onclick={invite}
        >
          <Share2 />
        </Button><Button
          variant="ghost"
          size="icon"
          aria-label="Ver jerarquía de las cartas"
          onclick={() => (hierarchyOpen = true)}
        >
          <BookOpen />
        </Button><Button
          variant="ghost"
          size="icon"
          aria-label="Salir de la mesa"
          onclick={() => (leaveOpen = true)}
        >
          <LogOut />
        </Button>
      </div>
    {/if}
  </header>
  {#if sceneReady}
    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {copied === 'code' ? 'Código copiado.' : copied === 'invite' ? 'Invitación copiada.' : ''}
    </p>
  {:else if copied}
    <p class="toast" role="status">Invitación copiada.</p>
  {/if}

  {#if error}
    {#key error}
      <div class="error match-error" role="alert" tabindex="-1" {@attach focusAlert}>
        {error}
        {#if updateRequired}
          <Button onclick={() => window.location.reload()}>Actualizar juego</Button>
        {:else if !ready}
          <Button variant="outline" onclick={loadSession}>Reintentar sesión</Button>
        {/if}
      </div>
    {/key}
  {/if}

  {#if updating}
    <div class="update-notice" role="status" aria-live="polite">
      <strong>Estamos actualizando el juego.</strong>
      <p>
        Tu partida está guardada. Te reconectaremos automáticamente cuando termine la actualización.
      </p>
    </div>
  {/if}

  {#if !ready}
    <div class="entry-panel"><h1>Preparando la mesa…</h1></div>
  {:else if !user}
    <section class="entry-panel">
      <span class="eyebrow">Te guardaron un puesto</span>
      <h1>Bienvenido a {code}</h1>
      <p>Entra con tu nombre para jugar o mirar la partida.</p>
      <form
        class="fields"
        novalidate
        onsubmit={(e) => {
          e.preventDefault();
          void enter();
        }}
      >
        <div>
          <Label for="table-name">Tu nombre</Label><Input
            id="table-name"
            bind:value={name}
            oninput={() => {
              nameError = '';
              error = '';
              nameRevision++;
            }}
            aria-invalid={!!nameError}
            aria-describedby={nameError ? 'table-name-error' : undefined}
            minlength={2}
            maxlength={24}
            required
          />
          {#if nameError}
            <p id="table-name-error" class="field-error" role="alert">
              {nameError}
            </p>
          {/if}
        </div>
        <Button type="submit" disabled={busy}>Elegir mi puesto</Button><Button
          variant="outline"
          disabled={busy}
          onclick={() => enter()}
        >
          <Eye />Entrar a mirar
        </Button>
      </form>
    </section>
  {:else if !snapshot}
    <section class="entry-panel">
      <h1>{roomUnavailable ? 'Esta mesa ya no está disponible.' : `Conectando con ${code}…`}</h1>
      <p class="muted">
        {roomUnavailable && tournamentCode
          ? 'Vuelve al torneo para revisar el cruce.'
          : roomUnavailable
            ? 'Vuelve al inicio para buscar otra mesa.'
            : 'Si la mesa no existe, revisa el código de la invitación.'}
      </p>
      <Button href={resolve(returnTo)} variant="outline">
        {tournamentCode ? 'Volver al torneo' : 'Volver al inicio'}
      </Button>
    </section>
  {:else}
    <div class="match-grid">
      <main class="game-surface" bind:this={gameSurface}>
        {#if spectator}
          <div class={['spectator-bar', { 'waiting-spectator': !game }]}>
            {#if sceneReady}
              <label>
                <Eye size={16} aria-hidden="true" />
                <span class="sr-only">Estás mirando desde el puesto de</span>
                <select
                  value={snapshot.perspective}
                  onchange={(event) => perspective(Number(event.currentTarget.value))}
                >
                  {#each snapshot.seats as seat, i (seat.id || `empty-${i}`)}
                    {#if seat.id}<option value={i}>{seat.name}</option>{/if}
                  {/each}
                </select>
              </label>
            {:else}
              <span class="row"><Eye size={16} />Estás mirando</span>
              {#if game}
                {#each snapshot.seats as seat, i (seat.id || `empty-${i}`)}
                  {#if seat.id}
                    <Button
                      variant={snapshot.perspective === i ? 'secondary' : 'ghost'}
                      onclick={() => perspective(i)}
                    >
                      {seat.name}
                    </Button>
                  {/if}
                {/each}
              {/if}
            {/if}
          </div>
        {/if}

        {#if !game && snapshot.options?.ranked}
          <section class="rated-table">
            <strong>Liga · {snapshot.config.players === 4 ? '2 vs 2' : '1 vs 1'}</strong>
            <p>Esta partida cambia tus puntos de liga. Si abandonas después de empezar, pierdes.</p>
            {#if !user.registered}<Button href={resolve(`/?liga=${code}`)}>
                Entrar con mi cuenta
              </Button>{/if}
          </section>
        {/if}
        {#if spectator && !game && (!snapshot.options?.ranked || user.registered)}
          <SeatSelector
            {snapshot}
            disabled={busy || !connected}
            onselect={(seat) => void enter(seat)}
          />
        {/if}

        {#if !game}
          <div class="waiting-character-controls">
            {#if snapshot.series}
              <SeriesScore series={snapshot.series} viewer={snapshot.seat} />
            {/if}
            <WaitingCharacters
              {snapshot}
              showPreview={tableMode === '3d' && !wardrobeOpen}
              onselect={spectator ? perspective : undefined}
            />
            {#if !spectator && user.registered}
              <SocialDesk
                name={user.name}
                table={code}
                members={snapshot.seats.map((seat) => seat.name)}
                bind:open={friendsOpen}
              />
            {/if}
            <Wardrobe
              roomCode={spectator ? undefined : code}
              initialAppearance={spectator ? undefined : snapshot.seats[snapshot.seat]?.appearance}
              disabled={busy || !connected}
              onopenchange={(open) => (wardrobeOpen = open)}
            />
          </div>
        {/if}
        <div
          class={[
            'table-area',
            {
              'four-player': snapshot.config.players === 4,
              immersive: sceneReady,
              'duel-wait': snapshot.awaitingDuel && !updating,
            },
          ]}
        >
          {#if game}
            {#if tableMode === '3d' && !sceneFailed}
              <Table3D
                {snapshot}
                resetKey={sceneReset}
                localCut={submittedCut?.game === (snapshot.gameNumber ?? 1) &&
                submittedCut.hand === game.handNumber
                  ? submittedCut.point
                  : undefined}
                visible={sceneReady}
                quality={tableQuality}
                canSelectCard={myTurn && !busy}
                selectedBottom={bottom}
                selectedTop={top}
                cardLabels={cardLabelsEnabled}
                {poses}
                onloading={() => (sceneReady = sceneDealing = false)}
                onready={sceneLoaded}
                onfailure={sceneUnavailable}
                ondealing={(value) => (sceneDealing = value)}
                onlanded={(kind, seat) => cardSounds.landed(kind, snapshot, seat)}
                onoutcome={revealOutcome}
                onpose={sendPose}
                onselect={pickCard}
              />
            {/if}
            <div class="table-layer">
              <TableViewport immersive={sceneReady}>
                <FeltTable
                  cue={classicCue}
                  {prize}
                  {snapshot}
                  {seconds}
                  {myTurn}
                  immersive={sceneReady}
                  oninvite={invite}
                />
              </TableViewport>
              {#if (game.phase === 'hand_over' || game.phase === 'match_over') && !snapshot.cpuPaused && !snapshot.updating && !snapshot.paused && !awaiting && !(sceneReady ? sceneDealing : cardsMoving)}
                <TableResult
                  {snapshot}
                  {game}
                  {seconds}
                  immersive={sceneReady}
                  fresh={prize?.type === 'result'}
                  onrematch={() => send({ type: 'rematch' })}
                  onapplaud={() => send({ type: 'applaud' })}
                  onrecap={showRecap}
                  rematchDisabled={!connected || busy || updating}
                />
              {/if}
            </div>
          {:else}
            <FeltTable {snapshot} {seconds} {myTurn} oninvite={invite} />
          {/if}
        </div>

        {#if snapshot.awaitingDuel && !updating}
          <section
            class="cutting-panel duel-panel"
            aria-label={snapshot.options?.ranked
              ? 'Partida de liga'
              : snapshot.tournament
                ? 'Partida de torneo'
                : 'Reto privado'}
          >
            <span class="duel-title">
              <Swords size={16} />
              {#if snapshot.options?.ranked}Liga · {snapshot.config.players === 4
                  ? '2 vs 2'
                  : '1 vs 1'}
              {:else if snapshot.tournament}Torneo · {snapshot.tournament}
              {:else}Reto privado · Al mejor de {snapshot.series?.bestOf}{/if}
            </span>
            <h2 role="status">
              {spectator || snapshot.config.players === 4
                ? 'Esperando a los jugadores'
                : 'Esperando a ' + seatName(1 - snapshot.seat)}
            </h2>
            <p>
              {snapshot.options?.ranked
                ? 'Si falta alguien al vencer el plazo, nadie pierde puntos.'
                : snapshot.config.players === 4
                  ? 'El reloj empieza cuando los cuatro estén en la mesa.'
                  : 'El reloj empieza cuando los dos estén en la mesa.'}
            </p>
            {#if snapshot.reconnectDeadline}
              <span class="cut-countdown">
                Tiempo para entrar · {Math.max(
                  0,
                  Math.ceil((Date.parse(snapshot.reconnectDeadline) - now - offset) / 1000),
                )} s
              </span>
            {/if}
          </section>
        {:else if game?.phase === 'cutting' && !snapshot.cpuPaused && !snapshot.updating && !snapshot.paused}
          <section class="table-status cutting-panel" aria-label="Corte del mazo">
            <span class="cut-countdown" aria-label={seconds + ' segundos restantes'}>
              {seconds}s
            </span>
            <span class="eyebrow">
              {snapshot.series
                ? 'Partida ' +
                  (snapshot.series.wins[0] + snapshot.series.wins[1] + 1) +
                  ' de ' +
                  snapshot.series.bestOf +
                  ' · Serie ' +
                  snapshot.series.wins.join('–')
                : 'Antes de repartir'}
            </span>
            <h2>
              {game.turn === snapshot.seat
                ? 'Te toca partir.'
                : seatName(game.turn) + ' parte el mazo.'}
            </h2>
            <p>Elige dónde cortar las 40 cartas.</p>
            {#if game.turn === snapshot.seat}
              <div class="cut-controls">
                <Label for="cut-point">Punto de corte (1–39)</Label><Input
                  id="cut-point"
                  type="number"
                  min={1}
                  max={39}
                  bind:value={cutPoint}
                /><Button
                  disabled={!connected || busy || cutPoint < 1 || cutPoint > 39}
                  onclick={() => send({ type: 'cut', cut: cutPoint })}
                >
                  Partir el mazo
                </Button>
              </div>
            {/if}
          </section>
        {/if}

        {#if game}
          <section
            class={[
              'hand-area',
              {
                undealt: game.phase === 'cutting',
                spectator,
                replying,
                'my-turn': myTurn,
                choosing: cardChoice,
                'round-done': game.phase === 'hand_over' || game.phase === 'match_over',
              },
            ]}
            bind:offsetHeight={handHeight}
            inert={game.phase === 'cutting'}
            aria-hidden={game.phase === 'cutting'}
            aria-label="Tu mano"
          >
            <PrivoSummary {game} viewerSeat={snapshot.seat} />
            <div class="row spread hand-label">
              {#if sceneReady && !game.preview}
                {@render promptLine()}
              {/if}
              <div class="hand-heading">
                <div class="hand-value">
                  <span class="eyebrow">
                    {spectator && snapshot.options?.ranked
                      ? 'Liga · Cartas privadas'
                      : spectator
                        ? `Mano de ${seatName(snapshot.perspective)}`
                        : 'Tus cartas'}
                  </span>
                  {#if game.holding}
                    <p>
                      {game.holding.envido} de envido{game.holding.receta
                        ? ' · Receta'
                        : game.holding.flor
                          ? ` · Flor ${game.florValid ? 'válida' : 'quemada'}`
                          : ''}
                    </p>
                  {/if}
                </div>
                {#if burnMode}
                  <p role="status">Elige una carta para quemarla y pasar el turno.</p>
                {:else if stacking && canStack}
                  <p role="status">
                    {bottom === null
                      ? 'Primero elige abajo; después, arriba.'
                      : top === null
                        ? 'Ahora elige la de arriba.'
                        : 'Confirma con Jugar las dos.'}
                  </p>
                {/if}
              </div>
              {#if game.preview}
                <div class="preview" title={cardName(game.preview)}>
                  <img src={cardURL(game.preview)} width="23" height="36" alt="" />
                  <span>Viste para tu compañero: {cardName(game.preview)}</span>
                </div>
              {/if}
              {#if showCardPicker || showDeclaration}
                <div class="hand-tools">
                  {#if showCardPicker}
                    <Button
                      class="card-picker"
                      variant="outline"
                      aria-expanded={cardPicker}
                      aria-controls="table-hand-cards"
                      onclick={() => {
                        cardPicker = !cardPicker;
                        if (cardPicker) cardSounds.landed('fan');
                      }}
                    >
                      {#if !cardPicker && !sceneDealing && game.hand.some((c) => !c.used)}
                        <span class="mini-hand" aria-hidden="true">
                          {#each game.hand.filter((c) => !c.used) as held (held.index)}
                            <img alt="" width="18" height="28" src={cardURL(held.card)} />
                          {/each}
                        </span>
                      {:else}
                        <Layers size={15} aria-hidden="true" />
                      {/if}
                      {cardPicker ? 'Ocultar mano' : 'Ver mano'}
                    </Button>
                  {/if}
                  {#if showDeclaration}
                    <div class="declaration-control">
                      <Button
                        class={declaration ? 'declared' : ''}
                        variant="outline"
                        onclick={() => (declarationOpen = true)}
                      >
                        <Speech size={16} />{declaration
                          ? declarations.find((option) => option.value === declaration)?.label
                          : 'Decir…'}
                      </Button>
                    </div>
                  {/if}
                </div>
              {/if}
            </div>
            <div id="table-hand-cards" class="hand-cards" hidden={sceneReady && !cardPicker}>
              {#each game.hand as held (`${game.handNumber}:${held.index}`)}
                <Button
                  class={`hand-card ${held.used ? 'used' : ''} ${bottom === held.index ? 'selected-bottom' : ''} ${top === held.index ? 'selected-top' : ''}`}
                  data-hand-card={held.index}
                  variant="ghost"
                  disabled={held.used || !myTurn || busy}
                  aria-label={`${cardName(held.card)}${bottom === held.index ? ', abajo' : top === held.index ? ', arriba' : ''}`}
                  onclick={() => pickCard(held.index)}
                >
                  <span class="card-face">
                    <Card card={held.card} width={126} intro={false} />
                    {#if bottom === held.index}
                      <span class="card-selection">Abajo · 2.ª</span>
                    {:else if top === held.index}
                      <span class="card-selection">Arriba · 3.ª</span>
                    {/if}
                  </span>
                </Button>
              {/each}
            </div>
            {#if !spectator && game.phase === 'playing'}
              <Dialog.Root bind:open={declarationOpen}>
                <Dialog.Content>
                  <Dialog.Header>
                    <Dialog.Title>¿Qué vas a decir?</Dialog.Title>
                    <Dialog.Description>
                      La declaración acompaña tu próxima jugada o respuesta.
                    </Dialog.Description>
                  </Dialog.Header>
                  <div class="declarations">
                    <span class="setting-label">Antes de jugar o responder, elige qué decir:</span>
                    <div class="row">
                      {#each declarations as option (option.value)}
                        <Button
                          variant={declaration === option.value ? 'secondary' : 'ghost'}
                          aria-pressed={declaration === option.value}
                          disabled={!declarationAvailable(option.value, game)}
                          onclick={() => {
                            declaration = option.value;
                            declarationOpen = false;
                          }}
                        >
                          {option.label}
                        </Button>
                      {/each}
                    </div>
                  </div>
                </Dialog.Content>
              </Dialog.Root>
              <div class="play-controls">
                {#if !sceneReady && !canStack && !canBurn}
                  {@render promptLine()}
                {/if}
                {#if canStack || canBurn}
                  <div class="row stack-controls">
                    {#if canStack}
                      <Button
                        variant="outline"
                        aria-pressed={stacking}
                        disabled={game.mandatoryStack}
                        onclick={() => {
                          stackMode = !stackMode;
                          burnMode = false;
                          bottom = null;
                          top = null;
                        }}
                      >
                        <Layers size={16} aria-hidden="true" />{stacking
                          ? 'Jugando pegado'
                          : 'Jugar pegado'}
                      </Button>
                    {/if}
                    {#if canBurn}
                      <Button
                        variant="outline"
                        disabled={busy || !connected}
                        aria-pressed={burnMode}
                        onclick={() => {
                          if (game.mandatoryStack) {
                            send({ type: 'burn', declaration });
                          } else {
                            burnMode = !burnMode;
                            stackMode = false;
                            bottom = null;
                            top = null;
                          }
                        }}
                      >
                        <Flame size={16} aria-hidden="true" />{game.mandatoryStack
                          ? 'Quemar las dos'
                          : burnMode
                            ? 'Cancelar quemado'
                            : 'Quemar carta'}
                      </Button>
                    {/if}
                    {#if stacking}
                      <Button
                        disabled={bottom === null ||
                          top === null ||
                          bottom === top ||
                          busy ||
                          !connected}
                        onclick={() =>
                          send({ type: 'stack', card: bottom ?? 0, top: top ?? 0, declaration })}
                      >
                        Jugar las dos
                      </Button>
                    {/if}
                  </div>
                {/if}

                <div class="canto-actions">
                  {#each primaryActions as command (actionKey(command))}
                    <Button
                      data-action={command.kind}
                      variant={command.kind === 'decline' ? 'outline' : 'default'}
                      disabled={cantoDisabled(command)}
                      onclick={() => send(command)}
                    >
                      {@render actionMark(command)}{commandLabel(command, game.pending?.kind)}
                    </Button>
                  {/each}
                  {#if moreActions.length}
                    <Button data-action="more" variant="outline" onclick={openMoreActions}>
                      {#if game.pending}<TrendingUp
                          size={16}
                          aria-hidden="true"
                        />{:else}<MoreHorizontal size={16} aria-hidden="true" />{/if}{game.pending
                        ? 'Subir / otros'
                        : 'Más cantos'}
                    </Button>
                  {/if}
                </div>
              </div>
              <Dialog.Root bind:open={moreActionsOpen}>
                <Dialog.Content>
                  <Dialog.Header>
                    <Dialog.Title>{game.pending ? 'Subir o responder' : 'Cantar'}</Dialog.Title>
                    <Dialog.Description>
                      Elige otro canto o una subida disponible.
                    </Dialog.Description>
                  </Dialog.Header>
                  <div class="more-cantos">
                    {#if raiseAmounts.length}
                      <div class="raise-field">
                        <Label for="raise">Piedras para subir</Label><Input
                          id="raise"
                          type="number"
                          min={Math.min(...raiseAmounts)}
                          max={Math.max(...raiseAmounts)}
                          bind:value={raise}
                        />
                        {#if !raiseAmounts.includes(raise ?? 0)}
                          <p class="field-error" role="alert">
                            Elige una subida de {Math.min(...raiseAmounts)} a {Math.max(
                              ...raiseAmounts,
                            )}.
                          </p>
                        {/if}
                      </div>
                    {/if}

                    {#each dialogActions as command (actionKey(command))}
                      <Button
                        data-action={command.kind}
                        variant={command.kind === 'decline' ? 'outline' : 'default'}
                        disabled={cantoDisabled(command)}
                        onclick={() => {
                          moreActionsOpen = false;
                          send(command);
                        }}
                      >
                        {@render actionMark(command)}{commandLabel(command, game.pending?.kind)}
                      </Button>
                    {/each}
                  </div>
                </Dialog.Content>
              </Dialog.Root>
            {:else}
              <div class="play-controls" aria-hidden="true"></div>
            {/if}
          </section>
        {/if}
        <span class={['connection-status', { online: connected }]}>
          {#if connected}<Wifi size={12} />{:else}<WifiOff size={12} />{/if}
          {connected ? 'En línea' : 'Reconectando…'}
        </span>
        {#if !connected && disconnectedAt && !updating && !roomUnavailable}
          <aside class="reconnect-notice" role="status">
            <p>
              Reintentando la conexión. La mesa se conserva por 2 minutos cuando todos se
              desconectan.{now - disconnectedAt >= 120_000
                ? ' La mesa podría haberse cerrado.'
                : ''}
            </p>
            <Button size="sm" variant="outline" onclick={() => connect()}>Reconectar ahora</Button>
          </aside>
        {/if}
        <div class="social-controls" role="group" aria-label="Herramientas de la partida">
          {#if !sceneReady}<Button
              class="details-toggle"
              variant="outline"
              aria-label={detailsOpen ? 'Cerrar detalles' : 'Detalles de la partida'}
              aria-expanded={detailsOpen}
              aria-controls="match-details"
              bind:ref={detailsToggle}
              onclick={toggleDetails}
            >
              <List size={18} />
            </Button>{/if}
          <Button
            variant="outline"
            size="icon"
            aria-label={cardsMuted ? 'Activar sonidos de cartas' : 'Silenciar cartas'}
            title={cardsMuted ? 'Activar sonidos de cartas' : 'Silenciar cartas'}
            aria-pressed={cardsMuted}
            onclick={toggleCardSounds}
          >
            {#if cardsMuted}<VolumeX size={18} />{:else}<Volume2 size={18} />{/if}
          </Button>
          {#if game?.phase === 'playing' && game.config.players === 4 && !spectator}
            <Button
              variant="outline"
              size="icon"
              aria-label="Hacer una seña"
              onclick={() => (signalsOpen = true)}
            >
              <Smile />
            </Button>
          {/if}
          <Button
            variant="outline"
            size="icon"
            aria-label={chatOpen ? 'Cerrar chat' : 'Abrir chat'}
            title={chatOpen ? 'Cerrar chat' : 'Abrir chat'}
            aria-expanded={chatOpen}
            onclick={() => (chatOpen = !chatOpen)}
          >
            {#if chatOpen}<X size={16} />{:else}<MessageCircle size={16} />{/if}
            {#if snapshot.chat.length}<span class="chat-count">{snapshot.chat.length}</span>{/if}
          </Button>
        </div>
        {#if chatOpen}
          <div class="chat-popover"><ChatPanel {snapshot} {connected} onmessage={sendChat} /></div>
        {/if}
        {#if snapshot.signals.length && !sceneReady}
          <div class="visible-signals" aria-live="polite">
            {#each snapshot.signals.slice(-2) as item (item.id)}
              <span>
                {signals.find((option) => option.kind === item.kind)?.emoji}
                {seatName(item.seat)}: {signals.find((option) => option.kind === item.kind)?.label}
              </span>
            {/each}
          </div>
        {/if}
      </main>
      <aside
        id="match-details"
        class={['match-details', { 'below-vira': sceneReady && !!game?.vira }]}
        aria-label="Detalles de la partida"
        tabindex="-1"
        bind:this={detailsPanel}
      >
        {#if sceneReady}
          <h2 class="details-heading">Detalles de la partida</h2>
          <div class="details-room-code">{@render roomCode()}</div>
        {:else}
          <Button class="details-close" variant="outline" onclick={() => closeDetails(true)}>
            <X size={16} />Cerrar detalles
          </Button>
        {/if}
        <div class="table-meta row spread">
          <span>
            {snapshot.config.target} piedras · {snapshot.config.florRequired
              ? 'Flor por derecho'
              : 'Flor libre'}
          </span>
          {#if game}
            <span>Mano {game.handNumber}</span>
          {/if}
        </div>
        {#if game && snapshot.series}
          <SeriesScore series={snapshot.series} viewer={snapshot.seat} />
        {/if}
        {#if sceneReady}<h3 class="details-section-title">Vista y cámara</h3>{/if}
        <TableRenderSettings
          mode={tableMode}
          quality={tableQuality}
          failed={sceneFailed}
          compact={sceneReady}
          onmode={(mode) => setTableMode(mode)}
          onquality={(quality) => setTableQuality(quality)}
        />
        {#if game?.lastHand}
          <Button variant="outline" onclick={showRecap}>Resumen de la última mano</Button>
        {/if}
        <label class="card-label-option">
          <input
            type="checkbox"
            checked={cardLabelsEnabled}
            onchange={(event) => toggleCardLabels(event.currentTarget.checked)}
          />
          <span>Mostrar valor y palo al pasar el cursor</span>
        </label>
        {#if sceneReady}
          <div class="table-menu-actions" role="group" aria-label="Acciones de la mesa">
            <Button variant="outline" onclick={invite}>
              <Share2 size={16} />Compartir invitación
            </Button>
            <Button variant="outline" onclick={() => copy('invite')}>
              {#if copied === 'invite'}<Check size={16} />{:else}<Link2 size={16} />{/if}
              Copiar enlace
            </Button>
            <Button
              variant="outline"
              aria-label="Ver jerarquía de las cartas"
              onclick={() => (hierarchyOpen = true)}
            >
              <BookOpen size={16} />Jerarquía de las cartas
            </Button>
            <Button class="table-leave-button" variant="outline" onclick={() => (leaveOpen = true)}>
              <LogOut size={16} />Salir de la mesa
            </Button>
          </div>
        {/if}
        <VoiceControls {code} />
        {#if cpuStatus !== 'idle'}
          <section class="cpu-status" aria-label="Estado de la CPU">
            <span role="status">
              {cpuStatus === 'loading'
                ? 'Preparando CPU…'
                : cpuStatus === 'thinking'
                  ? 'La CPU está pensando…'
                  : cpuStatus === 'error'
                    ? 'La CPU necesita ayuda'
                    : 'CPU lista'}
            </span>
            {#if cpuError}
              <p class="error" role="alert">{cpuError}</p>
              <Button variant="outline" onclick={() => cpu.retry()}>Reintentar CPU</Button>
            {/if}
          </section>
        {/if}
        {#if sceneReady}
          <details class="details-history">
            <summary>Historial de cantos</summary>
            <CantoHistory
              events={snapshot.cantoHistory ?? snapshot.events ?? []}
              viewerSeat={snapshot.seat}
            />
          </details>
        {:else}
          <CantoHistory
            events={snapshot.cantoHistory ?? snapshot.events ?? []}
            viewerSeat={snapshot.seat}
          />
        {/if}
      </aside>
      <Dialog.Root bind:open={signalsOpen}>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Hazle una seña</Dialog.Title>
            <Dialog.Description>
              Tu compañero puede verla. Un rival también podría pillarte.
            </Dialog.Description>
          </Dialog.Header>
          <div class="signal-options">
            {#each signals as item (item.kind)}
              <Button
                variant="outline"
                disabled={!connected}
                onclick={() => {
                  signal(item.kind);
                  signalsOpen = false;
                }}
              >
                <span aria-hidden="true">{item.emoji}</span>
                {item.label}
              </Button>
            {/each}
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  {/if}
</div>
{#if inviteOpen}
  <InviteDialog
    {code}
    onclose={closeInvite}
    onfriends={user?.registered && snapshot && !game && !spectator
      ? () => {
          inviteOpen = false;
          friendsOpen = true;
        }
      : undefined}
  />
{/if}
<Dialog.Root bind:open={recapOpen}>
  <Dialog.Content onCloseAutoFocus={restoreRecapFocus}>
    <Dialog.Header>
      <Dialog.Title>Resumen de la mano {recapSelection?.recap.handNumber}</Dialog.Title>
      <Dialog.Description>Las vueltas, los cantos y las piedras que se sumaron.</Dialog.Description>
    </Dialog.Header>
    {#if recapSelection}
      <HandRecap {...recapSelection} />
    {/if}
    {#if game && game.phase !== 'match_over' && !updating && !snapshot?.paused && !snapshot?.cpuPaused}
      <p class="muted text-sm">
        La partida sigue y los tiempos continúan mientras lees el resumen.
      </p>
    {/if}
  </Dialog.Content>
</Dialog.Root>
{#if hoveredCard && cardLabelsEnabled}
  <span
    class="card-hover-label"
    role="tooltip"
    style:left={hoveredCard.left + 'px'}
    style:top={hoveredCard.top + 'px'}
  >
    {hoveredCard.name}
  </span>
{/if}
<Dialog.Root bind:open={hierarchyOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>¿Cuál le gana a cuál?</Dialog.Title><Dialog.Description>
        La jerarquía del truco venezolano.
      </Dialog.Description>
    </Dialog.Header><Hierarchy />
  </Dialog.Content>
</Dialog.Root>
<Dialog.Root bind:open={leaveOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>¿Te vas de la mesa?</Dialog.Title><Dialog.Description>
        {snapshot?.tournament && !spectator && game?.phase !== 'match_over'
          ? snapshot.config.players === 4
            ? 'Si sales, tu dupla pierde este cruce y los rivales avanzan en el torneo.'
            : 'Si sales, pierdes este cruce y tu rival avanza en el torneo.'
          : snapshot?.awaitingDuel && snapshot.options?.ranked && !spectator
            ? 'Si sales antes de empezar, se cancela la mesa sin afectar los puntos de liga.'
            : snapshot?.awaitingDuel && !spectator
              ? 'Si sales antes de que llegue tu rival, el reto se cancela sin ganador.'
              : game && game.phase !== 'match_over' && !spectator
                ? 'Salir hace que todo tu equipo pierda la partida. Una desconexión, en cambio, mantiene los tiempos de juego.'
                : 'Puedes volver al inicio cuando quieras.'}
      </Dialog.Description>
    </Dialog.Header>
    <div class="row">
      <Button variant="outline" onclick={() => (leaveOpen = false)}>Me quedo</Button><Button
        variant="destructive"
        onclick={leave}
      >
        Salir de la mesa
      </Button>
    </div>
  </Dialog.Content>
</Dialog.Root>

<style>
  .card-hover-label {
    position: fixed;
    z-index: 80;
    transform: translateX(-50%);
    padding: 5px 9px;
    border: 1px solid #dace9e70;
    border-radius: 7px;
    background: #102c23f5;
    color: #f1f2e8;
    box-shadow: 0 3px 12px #0005;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
  }
  .card-label-option {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-block: 12px;
    font-size: 12px;
    line-height: 1.5;
    cursor: pointer;
  }
  .card-label-option input {
    margin-top: 3px;
    accent-color: #dace9e;
  }
  .match-page {
    position: relative;
    min-height: 100dvh;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
      env(safe-area-inset-left);
    overflow: hidden;
    color: #f1f2e8;
    background:
      radial-gradient(ellipse at 50% 40%, #315c465c, transparent 65%),
      repeating-linear-gradient(0deg, #ffffff02 0 1px, transparent 1px 3px),
      radial-gradient(ellipse at center, #194637, #0b211b);
    --border: #a9c1ac30;
    --field-error: #ffc2ad;
    --input: #a9c1ac30;
    --background: #162e26;
    --foreground: #f1f2e8;
    --primary: #dace9e;
    --primary-foreground: #1c3328;
    --secondary: #294a3b;
    --secondary-foreground: #f1f2e8;
    --muted-foreground: #a1b7a8;
    --accent: #315240;
    --accent-foreground: #f1f2e8;
  }
  .more-cantos {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .more-cantos :global(button) {
    max-width: 100%;
    white-space: normal;
  }
  :global(.details-close),
  :global(.details-toggle) {
    display: none;
  }
  .match-header {
    height: 64px;
    padding: 0 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: relative;
    z-index: 10;
    background: #091b1833;
    border-bottom: 1px solid #a9c1ac0d;
  }
  .match-header .brand {
    color: #eff0df;
    font-size: 20px;
    gap: 10px;
  }
  .match-header .brand-mark {
    background: #dace9e;
    color: #18372b;
    width: 29px;
    height: 29px;
    font-size: 23px;
  }
  .match-header .row {
    gap: 5px;
  }
  .match-header :global(button) {
    color: #aec2b3;
    width: 34px;
    height: 44px;
    min-height: 44px;
  }
  .match-header :global(svg) {
    width: 15px;
  }
  .room-code {
    font: 10px monospace;
    letter-spacing: 0.12em;
    color: #a2b5a6;
    margin-right: 10px;
  }
  .match-grid {
    position: relative;
  }
  .game-surface {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: calc(100dvh - 64px);
    padding-bottom: 22px;
    margin-right: 280px;
  }
  .table-area {
    position: relative;
    display: grid;
    flex: 1;
    min-height: 520px;
  }
  .match-details {
    position: absolute;
    top: 30px;
    right: 28px;
    z-index: 5;
    width: 224px;
  }
  .cpu-status {
    display: grid;
    gap: 8px;
    padding: 12px 14px;
    margin-bottom: 12px;
    border: 1px solid #e8e4ce24;
    border-radius: 14px;
    background: #152d26;
    font-size: 0.85rem;
  }
  .table-meta {
    margin-bottom: 20px;
    flex-direction: column;
    align-items: flex-end;
    gap: 7px;
    color: #94b09e;
    font-size: 9px;
  }
  .connection-status {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #94b09e;
    font-size: 9px;
    margin-right: auto;
  }
  .reconnect-notice {
    position: absolute;
    z-index: 30;
    left: 8px;
    bottom: 28px;
    width: min(360px, calc(100% - 76px));
    padding: 12px;
    border: 1px solid #94b09e;
    border-radius: 10px;
    background: #152d26;
    font-size: 14px;
  }
  .reconnect-notice p {
    margin: 0 0 8px;
  }
  .hand-area {
    position: relative;
    flex-shrink: 0;
    margin: 0 auto;
    z-index: 6;
    text-align: center;
  }
  .hand-label {
    color: #b7c7af;
    font-size: 10px;
  }
  .hand-cards {
    display: flex;
    justify-content: center;
    align-items: flex-end;
  }
  .hand-cards :global(.hand-card) {
    padding: 0;
    height: auto;
    min-width: 0;
    border-radius: 8px;
    position: relative;
    background: transparent;
    box-shadow: none;
    transition: none;
  }
  .card-face {
    display: block;
    position: relative;
    pointer-events: none;
    transform-origin: 50% 100%;
    transition: transform 80ms ease-out;
    box-shadow: 0 8px 14px #061a1550;
  }
  .hand-cards :global(.hand-card + .hand-card) {
    margin-left: -27px;
  }
  .hand-cards :global(.hand-card:nth-child(1) .card-face) {
    transform: translateY(8px) rotate(-10deg);
  }
  .hand-cards :global(.hand-card:nth-child(2) .card-face) {
    transform: translateY(-5px);
    z-index: 1;
  }
  .hand-cards :global(.hand-card:nth-child(3) .card-face) {
    transform: translateY(8px) rotate(10deg);
    z-index: 2;
  }
  .hand-cards :global(.hand-card:not(:disabled):hover),
  .hand-cards :global(.hand-card:focus-visible) {
    z-index: 4;
  }
  @media (hover: hover) and (pointer: fine) {
    .hand-cards :global(.hand-card:not(:disabled):hover .card-face) {
      transform: translateY(-12px);
    }
  }
  .hand-cards :global(.hand-card:focus-visible .card-face) {
    transform: translateY(-12px);
  }
  .hand-cards :global(.hand-card:disabled) {
    opacity: 1;
  }
  .hand-cards :global(.hand-card.used) {
    opacity: 0.14;
    box-shadow: none;
  }
  .hand-cards :global(.hand-card.selected-bottom .card-face),
  .hand-cards :global(.hand-card.selected-top .card-face) {
    outline: 3px solid #e0cb81;
    transform: translateY(-18px);
    z-index: 3;
  }
  .card-selection {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 5px;
    background: #e0cb81;
    color: #213b2b;
    font-size: 9px;
  }
  .declarations .row,
  .signal-options {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  .setting-label {
    font-size: 12px;
  }
  .raise-field {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .raise-field :global(label) {
    font-size: 9px;
    max-width: 65px;
    text-align: right;
  }
  .raise-field :global(input) {
    width: 55px;
    min-height: 44px;
    height: 44px;
  }
  .social-controls {
    position: absolute;
    bottom: 28px;
    right: 28px;
    display: flex;
    gap: 8px;
    z-index: 12;
  }
  .social-controls :global(button) {
    background: #172b25;
    color: #c3d0b9;
    border-color: #a0b7a333;
    min-height: 40px;
    height: 40px;
    font-size: 11px;
  }
  .chat-count {
    padding: 2px 5px;
    border-radius: 4px;
    background: #42604a;
    font-size: 9px;
  }
  .chat-popover {
    position: absolute;
    bottom: 80px;
    right: 28px;
    width: 300px;
    z-index: 15;
    filter: drop-shadow(0 15px 30px #06160d60);
  }
  .visible-signals {
    position: absolute;
    bottom: 90px;
    left: 28px;
    display: grid;
    gap: 5px;
    max-width: 210px;
    z-index: 7;
  }
  .visible-signals span {
    padding: 7px 10px;
    border: 1px solid #a7baa92b;
    border-radius: 8px;
    background: #182d26e6;
    font-size: 10px;
  }
  .spectator-bar {
    position: absolute;
    top: 90px;
    left: 28px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    z-index: 10;
    font-size: 10px;
  }
  .spectator-bar :global(button) {
    min-height: 44px;
    height: 44px;
    padding: 5px 9px;
    font-size: 10px;
  }
  .spectator-bar.waiting-spectator {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    margin: 20px 20px 0;
    max-width: none;
    font-size: 12px;
  }
  .waiting-character-controls {
    display: grid;
    gap: 8px;
    margin: 12px clamp(12px, 3vw, 20px);
  }
  .rated-table {
    background: #16344a;
    color: #d4edff;
    border: 1px solid #395d72;
    border-radius: 12px;
    padding: 12px 16px;
    margin: 16px;
    font-size: 0.9rem;
  }
  .rated-table :global(a) {
    margin-top: 10px;
  }
  .cutting-panel {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(440px, calc(100% - 24px));
    max-height: calc(100% - 16px);
    overflow: auto;
    padding: clamp(12px, 3dvh, 24px);
    display: grid;
    gap: 12px;
    text-align: center;
    background: #142e26f2;
    border: 1px solid #a5b5a62b;
    border-radius: 20px;
    box-shadow: 0 15px 70px #071a1640;
    z-index: 6;
  }
  .cut-countdown {
    color: #d8cb93;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .cutting-panel h2 {
    font-size: clamp(22px, 3.5dvh, 28px);
    line-height: 1.2;
  }
  .duel-wait :global(.table-status.paused) {
    display: none;
  }
  .duel-panel h2 {
    overflow-wrap: anywhere;
  }
  .duel-title {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 750;
    color: var(--gold);
  }
  .cutting-panel p {
    color: #a7bfaa;
    font-size: 12px;
  }
  .cut-controls {
    display: grid;
    grid-template-columns: 80px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
  }
  .cut-controls :global(label) {
    grid-column: 1 / -1;
    text-align: left;
    font-size: 11px;
  }
  .cut-controls :global(input) {
    min-width: 0;
    min-height: 44px;
  }
  .cut-controls :global(button) {
    white-space: nowrap;
    min-height: 44px;
  }
  .entry-panel {
    position: relative;
    max-width: 430px;
    margin: 12vh auto;
    display: grid;
    gap: 22px;
    padding: 30px;
  }
  .entry-panel h1 {
    font-size: 32px;
  }
  .entry-panel p {
    font-size: 13px;
    line-height: 1.7;
  }
  .update-notice {
    position: fixed;
    top: 76px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 60;
    width: min(480px, calc(100vw - 32px));
    padding: 16px 20px;
    border: 1px solid #d6c88b;
    border-radius: 14px;
    background: #1a3027;
    color: #f1f2e8;
    box-shadow: 0 12px 40px #0005;
  }
  .update-notice p {
    margin-top: 6px;
    font-size: 14px;
    line-height: 1.5;
  }
  .toast,
  .match-error {
    position: fixed;
    top: 70px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 60;
    padding: 12px 20px;
    border-radius: 10px;
    font-size: 12px;
  }
  .toast {
    background: #e4d6a6;
    color: #213b2b;
  }
  @media (max-height: 800px) and (min-width: 651px) {
    .table-area {
      min-height: 450px;
    }
  }
  @media (max-width: 1150px) {
    .game-surface {
      margin-right: 0;
    }
    .match-details {
      position: static;
      width: auto;
      margin: 0 24px 24px;
    }
    .table-meta {
      position: absolute;
      top: 30px;
      right: 28px;
      z-index: 5;
    }
  }
  @media (max-width: 650px) {
    .match-header {
      height: 54px;
      padding: 0 14px;
    }
    .match-header .brand {
      font-size: 16px;
    }
    .match-header .brand-mark {
      width: 24px;
      height: 24px;
      font-size: 19px;
    }
    .room-code {
      font-size: 8px;
      margin-right: 2px;
    }
    .match-header :global(button) {
      width: 30px;
      height: 44px;
      min-height: 44px;
    }
    .game-surface {
      min-height: calc(100dvh - 54px);
      padding-bottom: 74px;
    }
    .table-area {
      min-height: 460px;
    }
    .table-area.four-player {
      min-height: 540px;
    }
    .table-meta {
      top: 12px;
      right: 12px;
      font-size: 8px;
    }
    .match-details {
      margin: 0 12px 24px;
    }
    .hand-cards :global(.hand-card + .hand-card) {
      margin-left: -20px;
    }
    .social-controls {
      right: 12px;
      bottom: 12px;
    }
    .social-controls :global(button) {
      height: 44px;
      min-height: 44px;
    }
    .chat-popover {
      right: 12px;
      bottom: 57px;
      width: min(320px, calc(100vw - 24px));
    }
    .visible-signals {
      left: 12px;
      bottom: 12px;
      max-width: 185px;
    }
    .visible-signals span {
      font-size: 8px;
      padding: 5px 7px;
    }
    .spectator-bar {
      top: 55px;
      left: 12px;
      font-size: 8px;
      max-width: 100px;
    }
  }

  /* The table uses the space left by the hand and controls, rather than
     pushing those controls below a fixed minimum table height. */
  .active-match {
    height: 100dvh;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .active-match .match-header {
    flex: 0 0 48px;
    height: 48px;
  }
  .active-match .match-grid {
    flex: 1;
    min-height: 0;
  }
  .active-match .game-surface {
    height: 100%;
    min-height: 0;
    padding: 0 8px 24px;
  }
  .active-match .table-area {
    display: block;
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .active-match .table-layer {
    position: absolute;
    inset: 0;
  }
  .table-area.immersive .table-layer {
    pointer-events: none;
  }
  .active-match .hand-cards[hidden] {
    display: none;
  }
  :global(.card-picker) {
    min-height: 44px;
  }
  .active-match .hand-area {
    width: calc(100% - 104px);
    max-width: 880px;
    margin-left: auto;
    margin-right: auto;
  }
  .active-match .hand-label {
    min-height: 32px;
    margin-bottom: 2px;
  }
  .active-match .hand-area.undealt {
    /* Keep the hand/control space while cutting so the table does not zoom. */
    visibility: hidden;
  }
  .active-match .hand-area.spectator .play-controls {
    display: none;
  }
  .active-match .hand-label p {
    margin-top: 0;
  }
  .active-match .hand-cards {
    height: clamp(76px, 17dvh, 150px);
    min-height: 0;
    padding: 12px 0 6px;
  }
  .active-match .hand-cards :global(.hand-card) {
    height: 100%;
    min-height: 0;
  }
  .active-match .card-face {
    height: 100%;
  }
  .active-match .hand-cards :global(img) {
    height: 100%;
    width: auto;
  }
  .active-match .canto-actions {
    grid-row: 2;
  }
  .active-match .stack-controls {
    grid-row: 1;
  }
  .active-match .canto-actions,
  .active-match .stack-controls {
    display: flex;
    flex-wrap: nowrap;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
  }
  .active-match .play-controls :global(button) {
    white-space: normal;
    flex: 0 1 auto;
    max-width: 100%;
  }
  .active-match .social-controls {
    position: absolute;
    right: 8px;
    bottom: 24px;
    flex-direction: column;
    gap: 4px;
    margin: 0;
  }
  .active-match .social-controls :global(button) {
    min-height: 44px;
    height: 44px;
    width: 44px;
    padding: 0;
    position: relative;
  }
  .active-match .connection-status {
    position: absolute;
    left: 8px;
    bottom: 4px;
  }
  .active-match .chat-count {
    position: absolute;
    top: 0;
    right: 0;
  }
  .active-match .chat-popover {
    right: 60px;
    bottom: 24px;
    width: min(300px, calc(100% - 68px));
    --chat-max-height: calc(100dvh - 80px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  }
  .play-controls {
    /* Keep the tabletop at the same scale as calls become replies and card
       controls disappear. Each row retains a full touch target's height. */
    display: grid;
    grid-template-rows: 44px 44px;
    gap: 5px;
    align-content: center;
    align-items: center;
    margin-top: 4px;
    min-width: 0;
  }
  .active-match .match-details {
    top: 8px;
    bottom: 8px;
    overflow: auto;
  }
  .active-match .spectator-bar:not(.waiting-spectator) {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    flex-shrink: 0;
    max-width: none;
    gap: 4px;
  }
  .active-match .game-surface {
    margin-right: 0;
  }
  .active-match :global(.details-toggle),
  .active-match :global(.details-close) {
    display: inline-flex;
  }
  .active-match .match-details {
    display: none;
    position: absolute;
    top: 4px;
    right: 4px;
    bottom: 4px;
    width: min(320px, calc(100% - 8px));
    margin: 0;
    padding: 12px;
    border: 1px solid #a9c1ac30;
    border-radius: 12px;
    background: #102c23;
    z-index: 20;
  }
  .active-match.details-open .match-details {
    display: block;
  }
  .active-match .table-meta {
    position: static;
    margin-top: 8px;
  }
  @media (max-height: 500px) and (min-width: 520px) {
    .active-match .game-surface {
      margin-right: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(230px, 44%);
      grid-template-rows: minmax(0, 1fr);
      column-gap: 4px;
    }
    .active-match .table-area {
      grid-column: 1;
      grid-row: 1;
    }
    .active-match .hand-area {
      grid-column: 2;
      grid-row: 1;
      align-self: end;
    }
    .active-match .hand-cards {
      height: 90px;
    }
  }
  @media (max-height: 650px) {
    .active-match .hand-cards {
      height: 80px;
    }
  }

  .match-page.immersive-view {
    position: fixed;
    inset: 0;
    width: 100dvw;
    max-width: none;
    height: 100dvh;
    margin: 0;
    padding: 0;
    overflow: clip;
    isolation: isolate;
    --view-top: max(8px, env(safe-area-inset-top));
    --view-left: max(8px, env(safe-area-inset-left));
    --view-right: max(8px, env(safe-area-inset-right));
    --view-bottom: max(8px, env(safe-area-inset-bottom));
  }

  .immersive-view .match-grid,
  .immersive-view .game-surface,
  .immersive-view .table-area {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
  }

  .immersive-view .table-area {
    overflow: visible;
  }

  .immersive-view .match-header {
    position: absolute;
    top: var(--view-top);
    right: var(--view-right);
    z-index: 5;
    width: auto;
    height: auto;
    padding: 0;
    border: 0;
    background: transparent;
  }

  .immersive-view .match-header .brand {
    display: none;
  }

  .table-toolbar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .immersive-view :global(.copy-room-code),
  .immersive-view .match-header :global(.room-details-toggle) {
    width: auto;
    min-width: 44px;
    min-height: 44px;
    padding: 4px 9px;
    gap: 8px;
    border: 1px solid #c7d3b84c;
    border-radius: 9px;
    background: #10231af3;
    color: #f5f1df;
    box-shadow: 0 2px 9px #07110f55;
  }

  .immersive-view .match-header :global(.room-details-toggle) {
    background: #20382cf5;
    font-size: 13px;
    font-weight: 600;
  }

  .immersive-view .match-header :global(.room-details-toggle[aria-expanded='true']) {
    background: #ddd2a3;
    border-color: #ddd2a3;
    color: #17352a;
  }

  .immersive-view :global(.copy-room-code:hover),
  .immersive-view .match-header :global(.room-details-toggle[aria-expanded='false']:hover) {
    background: #2a4938f5;
  }

  .room-identity {
    display: grid;
    text-align: left;
    line-height: 1.05;
  }

  .room-identity > span {
    font-size: 10px;
    color: #b9c9b1;
  }

  .room-identity strong {
    margin-top: 2px;
    font-size: 14px;
    font-weight: 650;
    letter-spacing: 0.04em;
    font-variant-numeric: tabular-nums;
  }

  .immersive-view .hand-area,
  .immersive-view .cutting-panel {
    position: absolute;
    inset: auto auto var(--view-bottom) 50%;
    transform: translateX(-50%);
    width: min(620px, calc(100% - 120px - env(safe-area-inset-left) - env(safe-area-inset-right)));
    margin: 0;
    border-radius: 12px;
    border: 1px solid #c7d3b840;
    padding: 6px 8px;
    background: #10231aee;
  }

  .immersive-view .hand-area {
    z-index: 4;
    width: min(664px, calc(100% - 104px - 2 * max(var(--view-left), var(--view-right))));
    container-type: inline-size;
  }

  .immersive-view .hand-label {
    display: grid;
    justify-content: stretch;
    justify-items: center;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    font-size: 12px;
    min-height: 0;
    margin-bottom: 0;
    gap: 3px;
  }

  .immersive-view .hand-heading {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .immersive-view .preview {
    position: static;
    max-width: none;
    width: auto;
    font-size: 10px;
    line-height: 1.15;
  }

  .immersive-view .hand-tools {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px;
  }

  @container (min-width: 500px) {
    .immersive-view .hand-heading,
    .immersive-view .preview,
    .immersive-view .hand-tools {
      grid-area: 1 / 1;
    }

    .immersive-view .hand-heading {
      width: 32%;
    }

    .immersive-view .preview {
      justify-self: start;
      max-width: min(140px, calc(34% - 6px));
      text-align: left;
    }

    .immersive-view .hand-tools {
      justify-self: end;
      justify-content: end;
      max-width: calc(34% - 6px);
    }
  }

  .immersive-view .hand-label :global(.card-picker),
  .immersive-view .declaration-control :global(button) {
    min-width: 44px;
    min-height: 44px;
    width: auto;
    flex-direction: row;
    gap: 3px;
    padding: 4px 7px;
    font-size: 11px;
    white-space: normal;
  }

  .immersive-view .play-controls {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin-top: 3px;
  }

  @container (min-width: 500px) {
    .immersive-view .play-controls {
      flex-flow: row wrap;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
  }

  .immersive-view .stack-controls,
  .immersive-view .canto-actions {
    flex-wrap: wrap;
  }

  .immersive-view .canto-actions:not(:has(button)) {
    display: none;
  }

  .immersive-view .hand-cards {
    height: clamp(62px, 17dvh, 120px);
    padding: 4px 0;
  }

  .immersive-view .cutting-panel {
    width: min(435px, calc(100% - 120px));
    padding: 8px;
    gap: 5px;
  }

  .immersive-view .cutting-panel h2 {
    font-size: 16px;
  }

  .immersive-view .cut-controls {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 5px;
  }

  .immersive-view .cut-controls :global(input) {
    width: 64px;
  }

  .immersive-view .social-controls {
    z-index: 5;
    right: var(--view-right);
    bottom: var(--view-bottom);
  }

  .immersive-view .connection-status {
    left: var(--view-left);
    bottom: calc(var(--view-bottom) + 100px);
    z-index: 2;
    padding: 2px 4px;
    border-radius: 5px;
    background: #10231ae3;
  }

  .immersive-view .match-details {
    --details-top: calc(var(--view-top) + 50px);
    z-index: 9;
    top: var(--details-top);
    right: var(--view-right);
    bottom: auto;
    width: 302px;
    max-width: calc(100% - var(--view-left) - var(--view-right));
    max-height: calc(100dvh - var(--details-top) - var(--view-bottom));
    padding: 10px;
    background: #10251cf7;
    border-color: #a7bd9d55;
    box-shadow: 0 12px 32px #070f0cc0;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    outline: none;
  }

  .immersive-view .match-details.below-vira {
    --details-top: calc(109px + env(safe-area-inset-top));
  }

  .immersive-view.details-open .match-details {
    display: grid;
    gap: 6px;
  }

  .details-heading {
    margin: 2px 0 4px;
    font-size: 16px;
    font-weight: 650;
    color: #f4ebce;
  }

  .table-menu-actions :global(button),
  .immersive-view .match-details :global(.voice-controls button) {
    min-width: 44px;
    min-height: 44px;
  }

  .details-room-code {
    display: none;
  }

  .immersive-view .table-meta {
    flex-direction: row;
    align-items: baseline;
    gap: 4px;
    margin: -4px 0 4px;
    color: #bdcbb6;
    font-size: 11px;
  }

  .details-section-title {
    margin: 2px 0 0;
    color: #e7d9a8;
    font-size: 12px;
    font-weight: 650;
  }

  .immersive-view .card-label-option {
    min-height: 44px;
    margin: 0;
    align-items: center;
  }

  .immersive-view .card-label-option input {
    margin: 0;
  }

  .table-menu-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px;
    margin-bottom: 3px;
  }

  .table-menu-actions :global(button) {
    justify-content: flex-start;
    gap: 6px;
    padding: 5px 7px;
    text-align: left;
    white-space: normal;
    line-height: 1.15;
    font-size: 11px;
  }

  .table-menu-actions :global(.table-leave-button) {
    color: #f0c6b7;
  }

  .immersive-view .match-details :global(.voice-controls) {
    margin: 0;
    padding: 6px;
    border-radius: 9px;
  }

  .details-history summary {
    min-height: 44px;
    align-content: center;
    padding-inline: 6px;
    color: #e9e3ca;
    font-size: 12px;
    cursor: pointer;
  }

  @media (max-width: 1250px) {
    .immersive-view .match-details.below-vira {
      max-height: calc(
        100dvh - var(--details-top) - var(--table-caption-bottom, var(--view-bottom))
      );
    }
  }

  .immersive-view .chat-popover {
    right: calc(var(--view-right) + 47px);
    bottom: var(--view-bottom);
    z-index: 6;
  }

  .immersive-view .visible-signals {
    position: absolute;
    top: calc(var(--view-top) + 106px);
    left: var(--view-left);
    margin: 0;
    pointer-events: none;
  }

  .immersive-view .match-error,
  .immersive-view .update-notice,
  .immersive-view .reconnect-notice,
  .immersive-view .toast {
    position: absolute;
    inset: calc(var(--view-top) + 108px) auto auto 50%;
    z-index: 7;
    transform: translateX(-50%);
    width: min(370px, calc(100% - 20px));
    margin: 0;
  }

  .immersive-view .reconnect-notice {
    max-width: 270px;
  }

  .immersive-view .spectator-bar:not(.waiting-spectator) {
    position: absolute;
    z-index: 4;
    inset: calc(var(--view-top) + 107px) auto auto var(--view-left);
    max-width: min(230px, calc(100% - 76px));
    margin: 0;
    padding: 3px;
    border-radius: 8px;
    background: #10231ac9;
  }

  .immersive-view .spectator-bar label {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .immersive-view .spectator-bar select {
    min-height: 44px;
    max-width: 180px;
    padding: 4px 8px;
    border: 1px solid #c7d3b840;
    border-radius: 6px;
    color: var(--foreground);
    background: #10231ae9;
    font-size: 12px;
  }

  @media (max-width: 760px) {
    .immersive-view .connection-status {
      bottom: max(calc(var(--view-bottom) + 100px), calc(var(--table-caption-bottom, 0px) + 24px));
    }
  }

  @media (max-width: 520px) {
    .toolbar-room-code {
      display: none;
    }

    .details-room-code {
      display: block;
    }

    .details-room-code :global(.copy-room-code) {
      width: 100%;
      justify-content: space-between;
    }

    .immersive-view .spectator-bar:not(.waiting-spectator) {
      max-width: calc(50% - var(--view-left) - 4px);
    }

    .immersive-view .spectator-bar label,
    .immersive-view .spectator-bar select {
      min-width: 0;
    }

    .immersive-view .spectator-bar label :global(svg) {
      flex: none;
    }
  }

  /* One visual vocabulary for the legal actions in either view. */
  .active-match {
    --gold: #ffcf69;
    --ivory: #fff6dc;
    --jade: #81eac2;
    --nav: #0d2723f7;
    --line: #d4ead632;
  }
  .active-match:not(.immersive-view) {
    background:
      repeating-linear-gradient(95deg, transparent 0 2px, #07291912 2px 3px),
      repeating-linear-gradient(2deg, transparent 0 2px, #9be0a709 2px 3px),
      radial-gradient(ellipse 80% 72% at 50% 39%, #247758, #134637 62%, #092b24 100%);
  }
  .active-match:not(.immersive-view) .match-header {
    border-bottom: 1px solid #fce0a42b;
    background: #081f1dd9;
  }
  .active-match .room-code {
    font:
      650 12px 'Nunito Variable',
      sans-serif;
    letter-spacing: 0.05em;
    color: #e4e6cf;
  }
  .active-match .brand-mark {
    background: #ffcf69;
    color: #12372f;
  }
  .active-match .hand-heading {
    text-align: center;
    min-width: 0;
  }
  .active-match .hand-label .eyebrow {
    font-size: 12px;
    color: #fffcf1;
    line-height: 1.15;
    letter-spacing: 0.01em;
    font-weight: 675;
    text-transform: none;
  }
  .active-match .hand-heading p {
    color: var(--gold);
    font-size: 12px;
    line-height: 1.25;
    font-weight: 650;
  }
  .active-match .hand-heading p[role='status'] {
    font-size: 11px;
    line-height: 1.12;
    color: var(--ivory);
  }
  .active-match .hand-area {
    --trim: var(--line);
    border: 1px solid var(--trim);
    border-radius: 16px;
    background: var(--nav);
    box-shadow: 0 6px 22px #0319144a;
    transition: border-color 0.16s ease-out;
  }
  .active-match .hand-area.my-turn {
    --trim: #7ce1b880;
  }
  .active-match .hand-area.replying {
    --trim: #ffc56c;
  }
  .active-match .hand-area.choosing {
    --trim: var(--gold);
  }
  .action-prompt {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 13px;
    line-height: 1.2;
    color: #bfd2c6;
    font-weight: 650;
    min-width: 0;
  }
  .action-prompt span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .action-prompt :global(svg) {
    flex: none;
  }
  .action-prompt.replying {
    color: var(--gold);
  }
  .action-prompt.playing {
    color: var(--jade);
  }
  .active-match .play-controls .action-prompt {
    grid-row: 1;
  }
  .active-match .play-controls:not(:has(button)) .action-prompt {
    grid-row: 1/3;
  }
  .active-match .hand-label .action-prompt:not(.playing, .replying) {
    color: #baccc2;
  }
  .active-match .hand-area.my-turn .hand-tools :global(.card-picker) {
    border-color: #77d9b091;
    color: #b2f6d8;
    background: #153d34;
  }
  .active-match .stack-controls :global(button),
  .active-match .canto-actions :global(button),
  .active-match .hand-tools :global(button),
  .more-cantos :global(button) {
    height: 44px;
    min-width: 44px;
    min-height: 44px;
    font-size: 14px;
    font-weight: 675;
    letter-spacing: normal;
    gap: 6px;
    padding: 4px 14px;
    border: 1px solid var(--line, #d4ead632);
    line-height: 1.1;
    border-radius: 10px;
    text-wrap: balance;
    color: #f0f3e8;
    background: #1b3933;
    box-shadow: inset 0 1px 0 #ffffff08;
  }
  .active-match .stack-controls :global(button),
  .active-match .hand-tools :global(button) {
    color: #d3e4da;
    font-weight: 600;
    padding-inline: 10px;
    font-size: 13px;
    background: #142f2b;
  }
  .active-match .stack-controls :global(button[aria-pressed='true']),
  .active-match .hand-tools :global(button.declared),
  .active-match .hand-tools :global(button[aria-expanded='true']) {
    background: #443823;
    color: var(--gold);
    border-color: #ffc458aa;
  }
  .active-match .stack-controls :global(button:disabled[aria-pressed='true']) {
    opacity: 1;
  }
  .active-match .stack-controls :global(.cn-button-variant-default) {
    color: #102518;
    background: #8ce9c2;
  }
  .active-match .canto-actions :global(button[data-action='truco']),
  .more-cantos :global(button[data-action='truco']) {
    background: linear-gradient(117deg, #ce4931, #b73023);
    border-color: #ff995e;
    color: #fffbee;
    font-weight: 725;
    font-size: 16px;
    box-shadow:
      inset 0 0 0 2px #af332761,
      0 2px 10px #c333201d;
  }
  .active-match
    .canto-actions
    :global(button:is([data-action='envido'], [data-action='ley_envido'], [data-action='flor'])),
  .more-cantos :global(button:is([data-action='raise'], [data-action='falta'])) {
    background: #ffd371;
    color: #30230c;
    border-color: #ffe197;
  }
  .active-match .canto-actions :global(button[data-action='accept']) {
    background: #87eac0;
    color: #092e24;
    border-color: #c0ffdf;
    font-size: 15px;
  }
  .active-match .canto-actions :global(button[data-action='decline']) {
    background: #3b2927;
    color: #ffd6c6;
    border-color: #c47a60;
  }
  .active-match .canto-actions :global(button[data-action='more']) {
    font-size: 13px;
    color: #e6eee6;
  }
  .active-match .play-controls :global(button:hover:enabled),
  .active-match .hand-tools :global(button:hover:enabled),
  .more-cantos :global(button:hover:enabled) {
    filter: brightness(1.13);
    border-color: #fff1c2;
  }
  .active-match .play-controls :global(button:active:enabled),
  .active-match .hand-tools :global(button:active:enabled) {
    box-shadow: inset 0 0 0 3px #080e1b39;
  }
  .active-match .play-controls :global(button:focus-visible),
  .active-match .hand-tools :global(button:focus-visible) {
    outline: 3px solid var(--ivory);
    outline-offset: 2px;
  }
  .active-match .card-face {
    box-shadow: 0 4px 5px #030e0c59;
  }
  .active-match .hand-cards :global(.hand-card + .hand-card) {
    margin-left: -16px;
  }
  .active-match .hand-cards :global(.hand-card.used) {
    opacity: 0.24;
  }
  .active-match .hand-cards :global(.hand-card.selected-bottom .card-face),
  .active-match .hand-cards :global(.hand-card.selected-top .card-face) {
    outline-color: var(--gold);
    transform: translateY(-9px);
  }
  .active-match .hand-cards :global(.hand-card.selected-top .card-face) {
    outline-color: var(--jade);
  }
  .active-match .card-selection {
    background: var(--gold);
    padding: 4px 0;
    font-weight: 700;
  }
  .active-match .hand-cards :global(.hand-card.selected-top .card-selection) {
    background: var(--jade);
  }
  .more-cantos {
    flex-direction: column;
    gap: 8px;
  }
  .more-cantos :global(button) {
    justify-content: flex-start;
    height: auto;
    min-height: 48px;
    text-align: left;
    font-size: 15px;
    gap: 10px;
  }
  .active-match .social-controls {
    gap: 0;
    background: var(--nav);
    border-radius: 13px;
    box-shadow:
      0 0 0 1px var(--line),
      0 4px 10px #02161340;
    overflow: hidden;
  }
  .active-match .social-controls :global(button) {
    color: #f4efda;
    background: transparent;
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }
  .active-match .social-controls :global(button + button) {
    border-top: 1px solid var(--line);
  }
  .active-match .social-controls :global(button:hover),
  .active-match .social-controls :global(button[aria-expanded='true']) {
    background: #2a4942;
    color: var(--gold);
  }
  .active-match .social-controls :global(button:focus-visible) {
    outline: 2px solid var(--gold);
    outline-offset: -3px;
  }
  .active-match .connection-status {
    font-weight: 600;
    color: #adcfbe;
    gap: 4px;
  }
  .active-match .connection-status :global(svg) {
    color: var(--jade);
  }
  .active-match .cutting-panel {
    background: var(--nav);
    border-color: #efcb8280;
  }
  .active-match .cutting-panel :global(button) {
    background: var(--gold);
    color: #15261c;
    font-weight: 700;
  }
  .active-match .cut-countdown {
    color: var(--gold);
    font-weight: 700;
  }
  .active-match:not(.immersive-view) .hand-area {
    padding: 6px 10px 10px;
  }
  .active-match:not(.immersive-view) .hand-area.choosing .hand-heading {
    display: flex;
    flex-flow: column;
    justify-content: center;
  }
  .active-match:not(.immersive-view) .hand-area.choosing .hand-heading .eyebrow {
    display: none;
  }
  .active-match:not(.immersive-view) .hand-label {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.48fr) minmax(0, 1fr);
    gap: 4px;
    align-items: center;
    height: 44px;
    margin: 0;
  }
  .active-match:not(.immersive-view) .hand-heading {
    grid-area: 1/2;
    overflow-wrap: anywhere;
  }
  .active-match:not(.immersive-view)
    .hand-area.choosing
    .hand-label:not(:has(.preview))
    .hand-heading {
    grid-column: 1/3;
  }
  .preview img {
    display: none;
  }
  @media (max-width: 650px), (max-height: 500px) {
    .active-match:not(.immersive-view) .preview img {
      display: block;
      margin-inline: auto;
      border-radius: 3px;
    }
    .active-match:not(.immersive-view) .preview span {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  .active-match:not(.immersive-view) .hand-tools {
    display: flex;
    grid-area: 1/3;
    justify-content: end;
    min-width: 0;
  }
  .active-match:not(.immersive-view) .declaration-control {
    display: flex;
    justify-content: end;
    max-width: 100%;
    min-width: 0;
  }
  .active-match:not(.immersive-view) .preview {
    position: static;
    grid-area: 1/1;
    max-width: none;
    width: auto;
    line-height: 1.2;
    font-size: 10px;
    color: #d1e9dd;
  }
  .active-match:not(.immersive-view) .hand-cards {
    padding: 9px 0 13px;
  }
  @media (min-width: 940px) and (min-height: 501px) {
    .active-match:not(.immersive-view) .hand-area {
      display: grid;
      width: min(1100px, calc(100% - 118px));
      max-width: none;
      padding: 6px 12px;
      grid-template-columns: 1fr clamp(254px, 22vw, 348px) 1fr;
      grid-template-rows: auto clamp(155px, 20dvh, 190px);
      align-items: center;
      gap: 0 8px;
    }
    .active-match:not(.immersive-view) .hand-area :global(.privo-summary) {
      grid-area: 1/1/2/-1;
      width: 100%;
    }
    .active-match:not(.immersive-view) .hand-label {
      grid-area: 2/1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      height: auto;
      gap: 5px;
    }
    .active-match:not(.immersive-view) .hand-label .eyebrow {
      font-size: 14px;
    }
    .active-match:not(.immersive-view) .hand-heading p {
      font-size: 15px;
    }
    .active-match:not(.immersive-view) .hand-cards {
      height: 100%;
      grid-area: 2/2;
      padding: 12px 0 17px;
    }
    .active-match:not(.immersive-view) .play-controls {
      grid-area: 2/3;
      margin: 0;
    }
    .active-match:not(.immersive-view) .preview {
      font-size: 12px;
    }
    .active-match:not(.immersive-view) .hand-area.spectator .hand-label {
      grid-column: 1;
    }
    .active-match:not(.immersive-view) .canto-actions :global(button) {
      padding: 5px 10px;
    }
    .active-match:not(.immersive-view) .hand-tools :global(button) {
      min-width: 110px;
    }
  }
  @media (max-width: 1150px) {
    .active-match:not(.immersive-view) .play-controls :global(button) {
      padding-inline: 7px;
      font-size: 12px;
      gap: 4px;
    }
  }
  @media (max-width: 680px), (max-height: 500px) {
    .active-match:not(.immersive-view) .hand-area {
      padding-inline: 6px;
    }
    .active-match:not(.immersive-view) .play-controls :global(button),
    .active-match:not(.immersive-view) .hand-tools :global(button) {
      padding: 3px 5px;
      gap: 3px;
      font-size: 12px;
    }
    .active-match:not(.immersive-view) .hand-tools :global(button) {
      width: auto;
      max-width: 100%;
      flex-direction: row;
      white-space: normal;
    }
    .active-match:not(.immersive-view) .hand-heading p {
      font-size: 11px;
    }
    .active-match:not(.immersive-view) .hand-heading p[role='status'] {
      font-size: 10px;
    }
    .active-match:not(.immersive-view) .hand-tools :global(button svg),
    .active-match:not(.immersive-view) .play-controls :global(button svg) {
      display: none;
    }
    .active-match:not(.immersive-view) .play-controls :global(button) {
      flex: 1 1 auto;
    }
    .active-match:not(.immersive-view) .hand-cards {
      padding-block: 9px 14px;
    }
    .active-match:not(.immersive-view) .canto-actions :global(button[data-action='truco']) {
      font-size: 14px;
    }
    .active-match:not(.immersive-view)
      .hand-area
      .canto-actions
      :global(button[data-action='more']) {
      font-size: 11px;
    }
  }
  @media (max-width: 479px) {
    .active-match:not(.immersive-view) .hand-area {
      width: calc(100% - 100px);
    }
    .active-match .match-header .row {
      flex-wrap: nowrap;
      gap: 0;
    }
    .active-match .match-header .room-code {
      white-space: nowrap;
      font-size: 11px;
    }
    .active-match .match-header {
      padding-inline: 8px;
    }
    .active-match:not(.immersive-view) .hand-cards {
      height: clamp(80px, 15dvh, 120px);
    }
    .active-match:not(.immersive-view) .hand-cards :global(.hand-card + .hand-card) {
      margin-left: -12px;
    }
    .active-match:not(.immersive-view) .hand-tools :global(button) {
      font-size: 11px;
    }
  }
  @media (max-width: 385px) {
    .active-match:not(.immersive-view) .brand {
      font-size: 0;
      gap: 0;
    }
    .active-match:not(.immersive-view) .play-controls :global(button) {
      font-size: 11px;
      padding: 3px;
    }
    .active-match:not(.immersive-view) .hand-heading p {
      font-size: 10px;
    }
  }
  @media (max-height: 500px) and (min-width: 520px) {
    .active-match:not(.immersive-view) .hand-area {
      width: calc(100% - 52px);
      justify-self: start;
      margin-inline: 0;
    }
    .active-match:not(.immersive-view) .hand-cards {
      height: clamp(65px, 22dvh, 99px);
    }
    .active-match:not(.immersive-view) .hand-label {
      height: 42px;
    }
    .active-match:not(.immersive-view) .play-controls {
      margin: 0;
    }
  }

  .active-match:not(.immersive-view) .game-surface:has(:global(.result-stage.match))::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 4;
    pointer-events: none;
    background: radial-gradient(ellipse at 50% 40%, #173a2d55, #031713cc);
  }
  .active-match:not(.immersive-view) .game-surface:has(:global(.result-stage.match)) .hand-area {
    z-index: 3;
  }
  @media (max-width: 519px) and (max-height: 650px) {
    .active-match .game-surface:has(:global(.result-stage.match)) .hand-area .play-controls {
      display: none;
    }
  }
  @media (max-width: 730px) {
    .immersive-view .hand-area.round-done ~ .connection-status.online {
      top: calc(var(--view-top) + 103px);
      bottom: auto;
    }
  }
  .immersive-view .hand-area.round-done {
    display: none;
  }
  .immersive-view .hand-area .hand-tools :global(button) {
    padding-inline: 7px;
    gap: 4px;
    font-size: 12px;
  }
  .immersive-view .hand-area .play-controls :global(button) {
    padding-inline: 13px;
  }
  .immersive-view .hand-label .action-prompt {
    grid-area: 1/1;
    justify-self: start;
    padding-left: 6px;
    max-width: 30%;
  }
  .mini-hand {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .mini-hand img {
    width: 18px;
    height: 28px;
    border-radius: 2px;
    box-shadow: 0 0 0 1px #10211b;
    transform: rotate(-7deg);
  }
  .mini-hand img + img {
    margin-left: -7px;
    transform: rotate(5deg);
  }
  .mini-hand img:nth-child(3) {
    transform: rotate(12deg);
  }
  @container (min-width:500px) {
    .immersive-view .hand-tools {
      max-width: 37%;
    }
    .immersive-view .hand-area .hand-label .hand-tools :global(button) {
      padding-inline: 6px;
      white-space: normal;
    }
    .immersive-view .hand-area .play-controls {
      row-gap: 4px;
    }
    .immersive-view .hand-area.choosing .play-controls :global(button) {
      padding-inline: 7px;
      font-size: 12px;
    }
    .immersive-view .hand-area.choosing .play-controls :global(button svg) {
      display: none;
    }
    .immersive-view .hand-area.choosing .hand-heading {
      width: 36%;
    }
    .immersive-view .hand-area.choosing .hand-heading p[role='status'] {
      font-size: 10px;
      line-height: 1.05;
      text-wrap: balance;
    }
  }
  @container (min-width:500px) and (max-width:620px) {
    .immersive-view .stack-controls :global(button svg) {
      display: none;
    }
    .immersive-view .hand-area .play-controls :global(button) {
      padding-inline: 9px;
      font-size: 13px;
    }
    .mini-hand img {
      width: 14px;
      height: 22px;
    }
  }
  @container (max-width:499px) {
    .immersive-view .hand-area .hand-label {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr);
      grid-template-rows: auto;
      gap: 2px 4px;
    }
    .immersive-view .hand-area .action-prompt {
      display: none;
    }
    .immersive-view .hand-area .hand-tools {
      display: contents;
    }
    .immersive-view .hand-area .hand-heading {
      display: contents;
    }
    .immersive-view .hand-area .hand-value {
      grid-area: 1/2;
    }
    .immersive-view .hand-area .hand-heading p,
    .immersive-view .hand-area .hand-label .eyebrow {
      font-size: 11px;
    }
    .immersive-view .hand-area .hand-heading p[role='status'] {
      font-size: 10px;
      grid-column: 1/-1;
    }
    .immersive-view .hand-area .preview {
      grid-column: 1/-1;
    }
    .immersive-view .hand-area .hand-tools :global(.card-picker) {
      grid-area: 1/1;
    }
    .immersive-view .hand-area .declaration-control {
      grid-area: 1/3;
      width: 100%;
      min-width: 0;
    }
    .immersive-view .hand-area .hand-tools :global(button) {
      width: 100%;
      flex-direction: column;
      padding: 1px;
      gap: 2px;
      font-size: 10px;
      line-height: 1.08;
    }
    .immersive-view .mini-hand img {
      width: 14px;
      height: 21px;
    }
    .immersive-view .hand-area .play-controls :global(button) {
      font-size: 12px;
      flex: 1 1 0;
      padding: 4px 5px;
      gap: 3px;
      line-height: 1.1;
    }
    .immersive-view .hand-area .canto-actions,
    .immersive-view .hand-area .stack-controls {
      gap: 4px;
      width: 100%;
    }
    .immersive-view .hand-area .play-controls :global(button svg) {
      display: none;
    }
    .immersive-view .hand-area .canto-actions :global(button) {
      flex: 1 1 auto;
    }
    .immersive-view .hand-area .play-controls :global(button[data-action='more']) {
      font-size: 11px;
    }
    .immersive-view .hand-area .canto-actions :global(button[data-action='truco']) {
      font-size: 14px;
    }
  }
  @container (max-width:244px) {
    .immersive-view .hand-area .play-controls :global(button) {
      font-size: 11px;
      padding: 3px 2px;
    }
    .immersive-view .hand-area .hand-heading p {
      font-size: 10px;
    }
  }
</style>
