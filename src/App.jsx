
import { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

// â”€â”€â”€ CONSTANTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const C1_MAX = 314;
const C2_MAX = 314;
const CS_MAX = 1200;
const C1_OP_MAX = 300;
const C2_OP_MAX = 300;
const CS_OP_MAX = 1000;
const TEMP_MIN = 60;
const TEMP_MAX = 90;
const LEVEL_LOW_PCT = 0.15; // 15% = niveau bas
const FILL_RATE = 40 / 6;   // 40 L per 6 sim-seconds (10x faster for demo)
const HEAT_RATE = 1 / 0.8;  // 1Â°C per 0.8 sim-seconds at 100% (fast heating)
const COOL_RATE = 0.3;      // Â°C/s cooling
const TICK_MS = 500;        // simulation tick
const HISTORY_LEN = 60;     // data points for trends

const MAINTENANCE_PIN = "1234";

const ALARM_TYPES = {
  CRITICAL: "CRITIQUE",
  PROCESS: "PROCÃ‰DÃ‰",
  INFO: "INFO",
};

const DEMAND_STATES = {
  NONE: "Aucune demande",
  PENDING: "En attente",
  ASSIGNED_C1: "AffectÃ©e Ã  C1",
  ASSIGNED_C2: "AffectÃ©e Ã  C2",
  PREPARING: "En prÃ©paration",
  READY: "Eau prÃªte",
  TRANSFERRING_CS: "Transfert vers CS",
  DISTRIBUTING: "Distribution en cours",
  DONE: "TerminÃ©e",
  REJECTED: "RefusÃ©e â€” dÃ©faut cuve",
};

const TANK_STATES = {
  IDLE: "Inactif",
  FILLING: "Remplissage",
  HEATING: "Chauffage",
  APPROACHING: "Approche consigne",
  READY: "PrÃªt",
  COOLING: "Refroidissement",
  HOLDING: "Maintien",
  FAULT: "DÃ©faut",
  TRANSFERRING: "Transfert CS",
  DISTRIBUTING: "Distribution",
};

const SYSTEM_MODES = {
  AUTO: "AUTO",
  MANUAL: "MANUEL",
};

const USER_ROLES = {
  OPERATOR: "operator",
  MAINTENANCE: "maintenance",
  ADMIN: "admin",
};

const ROLE_LABELS = {
  [USER_ROLES.OPERATOR]: "OpÃ©rateur",
  [USER_ROLES.MAINTENANCE]: "Maintenance",
  [USER_ROLES.ADMIN]: "Admin",
};

const ROLE_TABS = {
  [USER_ROLES.OPERATOR]: ["demands", "hmi", "tanks", "trends"],
  [USER_ROLES.MAINTENANCE]: ["hmi", "regulation", "alarms", "simulation", "maintenance"],
  [USER_ROLES.ADMIN]: ["synoptic", "demands", "hmi", "tanks", "alarms", "trends", "regulation", "simulation", "maintenance", "plcsim", "tia"],
};

const STATION_PROFILES = {
  supervision: {
    key: "supervision",
    label: "POSTE SUPERVISION",
    subtitle: "SCADA / Admin",
    role: USER_ROLES.ADMIN,
    defaultTab: "synoptic",
    tabs: ["synoptic", "alarms", "trends", "regulation", "simulation", "maintenance"],
    processPriority: 2,
  },
  operator: {
    key: "operator",
    label: "POSTE OPERATEUR",
    subtitle: "HMI / Demandes OP",
    role: USER_ROLES.OPERATOR,
    defaultTab: "demands",
    tabs: ["demands", "hmi", "tanks", "trends"],
    processPriority: 1,
  },
  plc: {
    key: "plc",
    label: "POSTE AUTOMATE",
    subtitle: "PLCSIM / TIA",
    role: USER_ROLES.ADMIN,
    defaultTab: "plcsim",
    tabs: ["plcsim", "tia", "simulation", "maintenance", "alarms"],
    processPriority: 3,
  },
};

const SHARED_STATE_KEY = "digital-twin-react:shared-state:v2";
const PROCESS_LEADER_KEY = "digital-twin-react:process-leader:v2";
const SYNC_CHANNEL_NAME = "digital-twin-react:bus:v2";

const OPERATOR_STATES = {
  READY: "PrÃªt Ã  recevoir",
  WAITING: "Demande envoyÃ©e",
  RECEIVING: "RÃ©ception eau",
  RECEIVED: "Eau reÃ§ue",
  WORKING: "Travail en cours",
  DONE: "Lot terminÃ©",
  UNAVAILABLE: "Indisponible",
};

const PID_PROFILE_LIBRARY = [
  { key: "stable", label: "Stable", kp: 3.2, ki: 0.06, kd: 1.4 },
  { key: "rapide", label: "Rapide", kp: 6.2, ki: 0.18, kd: 0.7 },
  { key: "optimise", label: "OptimisÃ©", kp: 4.8, ki: 0.12, kd: 1.0 },
];

const DEFAULT_PID_GAINS = { kp: 4.8, ki: 0.12, kd: 1.0, label: "OptimisÃ©" };

const PUMP_DEFAULTS = {
  C1_IN: 80,
  C1_OUT: 70,
  C2_IN: 80,
  C2_OUT: 70,
  CS_IN: 70,
  CS_SOURCE: 35,
  CS_OUT: 80,
  OP1: 80,
  OP2: 80,
};

const PUMP_CHANNELS = [
  { key: "C1_IN", label: "P-C1 entrÃ©e", group: "C1" },
  { key: "C1_OUT", label: "P-C1 sortie", group: "C1" },
  { key: "C2_IN", label: "P-C2 entrÃ©e", group: "C2" },
  { key: "C2_OUT", label: "P-C2 sortie", group: "C2" },
  { key: "CS_IN", label: "P-CS entrÃ©e collecteur", group: "CS" },
  { key: "CS_SOURCE", label: "Source purifiÃ©e CS", group: "CS" },
  { key: "CS_OUT", label: "P-CS distribution", group: "CS" },
  { key: "OP1", label: "P-OP1 rÃ©ception", group: "OP" },
  { key: "OP2", label: "P-OP2 rÃ©ception", group: "OP" },
];

function makePumpMap(value = 0) {
  return PUMP_CHANNELS.reduce((acc, pump) => {
    acc[pump.key] = value;
    return acc;
  }, {});
}

function makePumpOverrideMap(value = false) {
  return PUMP_CHANNELS.reduce((acc, pump) => {
    acc[pump.key] = value;
    return acc;
  }, {});
}

function makePidGains(label = DEFAULT_PID_GAINS.label, gains = DEFAULT_PID_GAINS) {
  return {
    label,
    kp: gains.kp,
    ki: gains.ki,
    kd: gains.kd,
  };
}

function makePidRuntime() {
  return { integral: 0, lastError: 0, target: null };
}

// â”€â”€â”€ INITIAL STATE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function initTank(id, maxVol, opMaxVol, initVol, initTemp) {
  return {
    id,
    maxVol,
    opMaxVol,
    vol: initVol,
    temp: initTemp,
    setpoint: 75,
    pressure: 2.5,
    state: initVol > 0 ? TANK_STATES.HOLDING : TANK_STATES.IDLE,
    heaterOn: false,
    heaterPower: 0,
    mixerOn: initVol > maxVol * LEVEL_LOW_PCT,
    valveIn: 0,   // 0-100%
    valveOut: 0,
    fault: false,
    faultMsg: "",
    sensorFault: false,
    levelFault: false,
    pressureFault: false,
    pumpFault: false,
    mixerFault: false,
    flowFault: false,
    levelLow: initVol >= maxVol * LEVEL_LOW_PCT,
    levelHigh: initVol >= maxVol * 0.95,
    cumulIn: initVol,
    cumulOut: 0,
    flowIn: 0,
    flowOut: 0,
    alarmHighTemp: false,
    alarmLowLevel: false,
    alarmHighLevel: false,
    alarmOverPressure: false,
    csRefill: false,
    csRefillTarget: 0,
  };
}

function initState() {
  return {
    running: true,
    emergency: false,
    mode: SYSTEM_MODES.AUTO,
    heartbeat: { ok: true, pulse: false, count: 0, lostAlarmed: false },
    opcua: { connected: false, endpoint: "opc.tcp://192.168.0.10:4840", lastSeen: "", simulated: true },
    alarmsEnabled: true,
    demandSeq: 0,
    hmiTicketSeq: 0,
    bypassFault: false,
    bypassPos: 1, // 1=â†’CS, 2=â†’distribution
    tanks: {
      C1: initTank("C1", C1_MAX, C1_OP_MAX, 0, 20),
      C2: initTank("C2", C2_MAX, C2_OP_MAX, 0, 20),
      CS: initTank("CS", CS_MAX, CS_OP_MAX, 800, 75),
    },
    demands: {
      OP1: { state: DEMAND_STATES.NONE, vol: 0, temp: 0, assignedTo: null, route: null, seq: 0, confirmed: false, correctionStarted: false, volDelivered: 0, tempDelivered: 0 },
      OP2: { state: DEMAND_STATES.NONE, vol: 0, temp: 0, assignedTo: null, route: null, seq: 0, confirmed: false, correctionStarted: false, volDelivered: 0, tempDelivered: 0 },
    },
    operators: {
      OP1: { state: OPERATOR_STATES.READY, available: true, workProgress: 0, lastVol: 0, lastTemp: 0, activeSeq: 0, batchesDone: 0 },
      OP2: { state: OPERATOR_STATES.READY, available: true, workProgress: 0, lastVol: 0, lastTemp: 0, activeSeq: 0, batchesDone: 0 },
    },
    hmiTickets: [],
    valveBypass: 0,
    valveOP1: 0,
    valveOP2: 0,
    pressureOP1: 0,
    pressureOP2: 0,
    flowSetOP1: 80,   // operator-controlled flow opening % (0-100)
    flowSetOP2: 80,
    pumpOpenings: { ...PUMP_DEFAULTS },
    pumpResumeOpenings: null,
    manualPumpOverride: makePumpOverrideMap(false),
    csCorrection: { active: false, targetOp: null, targetTemp: 0, valve: 0 },
    pidGains: {
      C1: makePidGains(),
      C2: makePidGains(),
      CS: makePidGains("Stockage doux", { kp: 3.8, ki: 0.08, kd: 1.3 }),
    },
    pidRuntime: {
      C1: makePidRuntime(),
      C2: makePidRuntime(),
      CS: makePidRuntime(),
    },
    alarms: [],
    trendData: [],
    tickCount: 0,
  };
}

// â”€â”€â”€ ALARM HELPER â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
let alarmId = 0;
function makeAlarm(equipment, type, severity, message) {
  return {
    id: alarmId++,
    time: new Date().toLocaleTimeString("fr-FR"),
    equipment,
    type,
    severity,
    message,
    acked: false,
  };
}

function getStationProfileFromUrl() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const key = (params.get("station") || params.get("version") || "").toLowerCase();
  return STATION_PROFILES[key] || null;
}

function makeInstanceId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `station-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readJsonStorage(key) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function syncAlarmCounter(nextState) {
  const maxId = (nextState?.alarms || []).reduce((max, alarm) => Math.max(max, Number(alarm.id) || 0), -1);
  alarmId = Math.max(alarmId, maxId + 1);
}

function normalizeSharedState(nextState) {
  if (!nextState?.tanks || !nextState?.demands) return initState();
  syncAlarmCounter(nextState);
  return {
    ...initState(),
    ...nextState,
    heartbeat: { ...initState().heartbeat, ...(nextState.heartbeat || {}) },
    opcua: { ...initState().opcua, ...(nextState.opcua || {}) },
    alarmsEnabled: typeof nextState.alarmsEnabled === "boolean" ? nextState.alarmsEnabled : true,
  };
}

function loadInitialSharedState() {
  const envelope = readJsonStorage(SHARED_STATE_KEY);
  if (!envelope?.state) return initState();
  const sharedState = normalizeSharedState(envelope.state);
  return {
    ...sharedState,
    running: sharedState.emergency ? false : true,
  };
}

function makeEmptyDemand() {
  return {
    state: DEMAND_STATES.NONE,
    vol: 0,
    temp: 0,
    assignedTo: null,
    route: null,
    seq: 0,
    confirmed: false,
    correctionStarted: false,
    waitReason: "",
    volDelivered: 0,
    tempDelivered: 0,
  };
}

function isDemandActive(d) {
  return ![DEMAND_STATES.NONE, DEMAND_STATES.DONE, DEMAND_STATES.REJECTED].includes(d.state);
}

function tempCompatible(tankTemp, requestTemp) {
  return Math.abs(tankTemp - requestTemp) <= 2;
}

function operatorCanReceive(ns, opKey) {
  const op = ns.operators?.[opKey];
  return !!op && op.available && [OPERATOR_STATES.READY, OPERATOR_STATES.DONE].includes(op.state);
}

function csCanServe(ns, demand) {
  const cs = ns.tanks.CS;
  return ns.heartbeat.ok &&
    !ns.emergency &&
    !cs.fault &&
    !cs.sensorFault &&
    !cs.levelFault &&
    !cs.pressureFault &&
    !cs.pumpFault &&
    demand.vol <= CS_OP_MAX &&
    cs.vol >= demand.vol * 1.05 &&
    tempCompatible(cs.temp, demand.temp);
}

function csHasProblem(ns) {
  const cs = ns.tanks.CS;
  return cs.fault ||
    cs.sensorFault ||
    cs.levelFault ||
    cs.pressureFault ||
    cs.pumpFault ||
    cs.flowFault;
}

function ensurePumpState(ns) {
  ns.pumpOpenings = { ...PUMP_DEFAULTS, ...(ns.pumpOpenings || {}) };
  ns.manualPumpOverride = { ...makePumpOverrideMap(false), ...(ns.manualPumpOverride || {}) };
  if (typeof ns.alarmsEnabled !== "boolean") ns.alarmsEnabled = true;
  ns.opcua = ns.opcua || { connected: false, endpoint: "opc.tcp://192.168.0.10:4840", lastSeen: "", simulated: true };
  ns.hmiTickets = ns.hmiTickets || [];
  ns.hmiTicketSeq = ns.hmiTicketSeq || 0;
  ns.flowSetOP1 = clampNumber(ns.flowSetOP1 ?? ns.pumpOpenings.OP1, 0, 100);
  ns.flowSetOP2 = clampNumber(ns.flowSetOP2 ?? ns.pumpOpenings.OP2, 0, 100);
  ns.pumpOpenings.OP1 = ns.flowSetOP1;
  ns.pumpOpenings.OP2 = ns.flowSetOP2;
  ns.csCorrection = ns.csCorrection || { active: false, targetOp: null, targetTemp: 0, valve: 0 };
}

function pumpOpening(ns, key) {
  ensurePumpState(ns);
  return clampNumber(ns.pumpOpenings[key] ?? PUMP_DEFAULTS[key] ?? 0, 0, 100);
}

function actuatorOutputForChannel(state, key) {
  const tanks = state.tanks || {};
  if (key === "C1_IN") return tanks.C1?.valveIn || 0;
  if (key === "C1_OUT") return tanks.C1?.valveOut || 0;
  if (key === "C2_IN") return tanks.C2?.valveIn || 0;
  if (key === "C2_OUT") return tanks.C2?.valveOut || 0;
  if (key === "CS_IN") return state.csCorrection?.active ? 0 : (tanks.CS?.valveIn || 0);
  if (key === "CS_SOURCE") return state.csCorrection?.active ? state.csCorrection.valve : 0;
  if (key === "CS_OUT") return tanks.CS?.valveOut || 0;
  if (key === "OP1") return state.valveOP1 || 0;
  if (key === "OP2") return state.valveOP2 || 0;
  return 0;
}

function setTankValveFromPump(ns, tankId, valveKey, value, newAlarms = []) {
  const t = ns.tanks[tankId];
  if (!t) return 0;
  const blocked =
    ns.emergency ||
    !ns.heartbeat?.ok ||
    t.fault ||
    t.pumpFault ||
    (valveKey === "valveIn" && t.levelHigh) ||
    (valveKey === "valveOut" && !t.levelLow);

  const applied = blocked ? 0 : value;
  t[valveKey] = applied;
  if (blocked && value > 0 && newAlarms) {
    newAlarms.push(makeAlarm(tankId, ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${tankId} : ouverture ${valveKey} bloquÃ©e par sÃ©curitÃ©`));
  }
  return applied;
}

function applyPumpChannelOutput(ns, pumpKey, value, newAlarms = []) {
  ensurePumpState(ns);
  const opening = clampNumber(value, 0, 100);

  if (pumpKey === "C1_IN") return setTankValveFromPump(ns, "C1", "valveIn", opening, newAlarms);
  if (pumpKey === "C1_OUT") return setTankValveFromPump(ns, "C1", "valveOut", opening, newAlarms);
  if (pumpKey === "C2_IN") return setTankValveFromPump(ns, "C2", "valveIn", opening, newAlarms);
  if (pumpKey === "C2_OUT") return setTankValveFromPump(ns, "C2", "valveOut", opening, newAlarms);
  if (pumpKey === "CS_IN") {
    if (!ns.csCorrection?.active) return setTankValveFromPump(ns, "CS", "valveIn", opening, newAlarms);
    return 0;
  }
  if (pumpKey === "CS_SOURCE") {
    const cs = ns.tanks.CS;
    const blocked = ns.emergency || !ns.heartbeat?.ok || cs.fault || cs.levelHigh || cs.vol >= cs.opMaxVol || opening <= 0;
    if (blocked) {
      stopCsPurifiedSource(ns);
      if (opening > 0 && newAlarms) {
        newAlarms.push(makeAlarm("CS", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", "Source purifiÃ©e CS bloquÃ©e par sÃ©curitÃ©"));
      }
      return 0;
    }
    ns.csCorrection = { active: true, targetOp: "MANUEL", targetTemp: cs.setpoint, valve: opening };
    cs.valveIn = opening;
    cs.state = TANK_STATES.COOLING;
    return opening;
  }
  if (pumpKey === "CS_OUT") return setTankValveFromPump(ns, "CS", "valveOut", opening, newAlarms);
  if (pumpKey === "OP1") {
    ns.flowSetOP1 = opening;
    ns.valveOP1 = ns.emergency || !ns.heartbeat?.ok ? 0 : opening;
    ns.pressureOP1 = ns.valveOP1 > 0 ? 2.0 + (ns.valveOP1 / 100) * 0.8 : 0;
    return ns.valveOP1;
  }
  if (pumpKey === "OP2") {
    ns.flowSetOP2 = opening;
    ns.valveOP2 = ns.emergency || !ns.heartbeat?.ok ? 0 : opening;
    ns.pressureOP2 = ns.valveOP2 > 0 ? 2.0 + (ns.valveOP2 / 100) * 0.8 : 0;
    return ns.valveOP2;
  }
  return 0;
}

function closePumpChannelOutput(ns, pumpKey) {
  if (pumpKey === "C1_IN") ns.tanks.C1.valveIn = 0;
  if (pumpKey === "C1_OUT") ns.tanks.C1.valveOut = 0;
  if (pumpKey === "C2_IN") ns.tanks.C2.valveIn = 0;
  if (pumpKey === "C2_OUT") ns.tanks.C2.valveOut = 0;
  if (pumpKey === "CS_IN") ns.tanks.CS.valveIn = ns.csCorrection?.active ? ns.tanks.CS.valveIn : 0;
  if (pumpKey === "CS_SOURCE") stopCsPurifiedSource(ns);
  if (pumpKey === "CS_OUT") ns.tanks.CS.valveOut = 0;
  if (pumpKey === "OP1") {
    ns.valveOP1 = 0;
    ns.pressureOP1 = 0;
  }
  if (pumpKey === "OP2") {
    ns.valveOP2 = 0;
    ns.pressureOP2 = 0;
  }
}

function applyManualPumpOverrides(ns, newAlarms = []) {
  ensurePumpState(ns);
  Object.keys(ns.manualPumpOverride).forEach((pumpKey) => {
    if (ns.manualPumpOverride[pumpKey]) {
      applyPumpChannelOutput(ns, pumpKey, pumpOpening(ns, pumpKey), null);
    }
  });
}

function transferOpening(ns, fromTank) {
  return Math.min(pumpOpening(ns, `${fromTank}_OUT`), pumpOpening(ns, "CS_IN"));
}

function csUnavailableForDemand(ns, demand) {
  const cs = ns.tanks.CS;
  return csHasProblem(ns) ||
    csReceivingWater(ns) ||
    !csCanServe(ns, demand);
}

function csReceivingWater(ns) {
  return ns.csCorrection?.active ||
    ns.tanks.CS.valveIn > 0 ||
    Object.values(ns.demands).some((x) => x.state === DEMAND_STATES.TRANSFERRING_CS) ||
    ns.tanks.C1.csRefill ||
    ns.tanks.C2.csRefill;
}

function prepTankFree(ns, tid) {
  const t = ns.tanks[tid];
  if (tid === "C1" && ns.tanks.CS.fault) return false;
  return ns.heartbeat.ok &&
    !ns.emergency &&
    !t.fault &&
    !t.sensorFault &&
    !t.levelFault &&
    !t.pressureFault &&
    !t.pumpFault &&
    !t.flowFault &&
    !t.levelHigh &&
    !t.csRefill &&
    !Object.values(ns.demands).some((x) => x.assignedTo === tid && isDemandActive(x));
}

function getAlarmLedGroups(state) {
  const tankAlarmRows = ["C1", "C2", "CS"].flatMap((tid) => {
    const t = state.tanks[tid];
    return [
      { key: `${tid}-global`, label: `${tid} dÃ©faut gÃ©nÃ©ral`, active: t.fault, severity: "critical" },
      { key: `${tid}-pt100`, label: `${tid} PT100`, active: t.sensorFault, severity: "critical" },
      { key: `${tid}-level-analog`, label: `${tid} niveau analog.`, active: t.levelFault, severity: "process" },
      { key: `${tid}-hl`, label: `${tid} niveau haut HL`, active: t.levelHigh, severity: "process" },
      { key: `${tid}-ll`, label: `${tid} niveau bas LL`, active: t.alarmLowLevel, severity: "process" },
      { key: `${tid}-pressure`, label: `${tid} pression`, active: t.pressureFault || t.alarmOverPressure || t.pressure > 4.5, severity: "critical" },
      { key: `${tid}-flow`, label: `${tid} dÃ©bitmÃ¨tre`, active: t.flowFault, severity: "process" },
      { key: `${tid}-pump`, label: `${tid} pompe`, active: t.pumpFault, severity: "critical" },
      { key: `${tid}-mixer`, label: `${tid} mÃ©langeur`, active: t.mixerFault, severity: "process" },
    ];
  });

  return [
    {
      title: "Cuves / capteurs / actionneurs",
      items: tankAlarmRows,
    },
    {
      title: "DÃ©fauts globaux et sÃ©curitÃ©",
      items: [
        { key: "bypass", label: "DÃ©faut bypass C2", active: state.bypassFault, severity: "critical" },
        { key: "cs-c1-stop", label: "ArrÃªt CS = arrÃªt C1", active: state.tanks.CS.fault && state.tanks.C1.fault, severity: "critical" },
        { key: "cs-global", label: "DÃ©faut CS", active: state.tanks.CS.fault, severity: "critical" },
        { key: "opcua", label: "OPC UA liaison rÃ©elle", active: !state.opcua?.connected, severity: "critical" },
        { key: "emergency", label: "ArrÃªt d'urgence", active: state.emergency, severity: "critical" },
        { key: "heartbeat", label: "Perte heartbeat", active: !state.heartbeat.ok, severity: "critical" },
        { key: "invalid-demand", label: "Demande refusÃ©e", active: Object.values(state.demands).some((d) => d.state === DEMAND_STATES.REJECTED), severity: "process" },
      ],
    },
  ];
}

function stopAllActuators(ns, options = {}) {
  const { closePumpCommands = false, clearOverrides = true } = options;
  ensurePumpState(ns);
  ["C1", "C2", "CS"].forEach((tid) => {
    stopTankActuators(ns.tanks[tid]);
    const t = ns.tanks[tid];
    if (!t.fault) t.state = TANK_STATES.IDLE;
  });
  ns.valveBypass = 0;
  ns.valveOP1 = 0;
  ns.valveOP2 = 0;
  ns.pressureOP1 = 0;
  ns.pressureOP2 = 0;
  ns.csCorrection = { active: false, targetOp: null, targetTemp: 0, valve: 0 };
  if (clearOverrides) ns.manualPumpOverride = makePumpOverrideMap(false);
  if (closePumpCommands) {
    ns.pumpOpenings = makePumpMap(0);
    ns.flowSetOP1 = 0;
    ns.flowSetOP2 = 0;
  }
}

function stopTankActuators(t) {
  t.heaterOn = false;
  t.heaterPower = 0;
  t.mixerOn = false;
  t.valveIn = 0;
  t.valveOut = 0;
  t.flowIn = 0;
  t.flowOut = 0;
  t.csRefill = false;
  t.csRefillTarget = 0;
}

function applyCsC1StopInterlock(ns, newAlarms, reason) {
  const cs = ns.tanks.CS;
  const c1 = ns.tanks.C1;
  const alreadyLinked = c1.fault && c1.faultMsg === "ArrÃªt liÃ© CS";

  stopTankActuators(cs);
  stopTankActuators(c1);
  c1.fault = true;
  c1.faultMsg = "ArrÃªt liÃ© CS";
  c1.state = TANK_STATES.FAULT;
  ns.valveOP1 = 0;
  ns.valveOP2 = 0;
  ns.pressureOP1 = 0;
  ns.pressureOP2 = 0;

  Object.values(ns.demands).forEach((d) => {
    if (isDemandActive(d) && (d.assignedTo === "CS" || d.assignedTo === "C1")) {
      d.waitReason = "ArrÃªt CS = arrÃªt C1 â€” attente rÃ©armement";
    }
  });

  if (!alreadyLinked) {
    newAlarms.push(makeAlarm("C1", ALARM_TYPES.CRITICAL, "CRITIQUE", `ArrÃªt automatique C1 : ${reason}`));
  }
}

function startCsPurifiedSource(ns, demand, opKey, newAlarms) {
  ensurePumpState(ns);
  const cs = ns.tanks.CS;
  const opening = pumpOpening(ns, "CS_SOURCE");

  demand.assignedTo = "CS";
  demand.route = "CS";
  demand.waitReason = opening <= 0
    ? "CS trop chaud â€” source purifiÃ©e fermÃ©e (0%)"
    : `CS trop chaud â€” source purifiÃ©e ouverte ${opening}% pour ${opKey}`;
  cs.setpoint = demand.temp;

  if (opening <= 0 || cs.levelHigh || cs.vol >= cs.opMaxVol) {
    ns.csCorrection = { active: false, targetOp: opKey, targetTemp: demand.temp, valve: 0 };
    cs.valveIn = 0;
    return;
  }

  ns.csCorrection = { active: true, targetOp: opKey, targetTemp: demand.temp, valve: opening };
  cs.valveIn = opening;
  cs.state = TANK_STATES.COOLING;

  if (!demand.correctionStarted) {
    demand.correctionStarted = true;
    newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
      `Source purifiÃ©e CS dÃ©marrÃ©e â€” CS ${cs.temp.toFixed(1)}Â°C > demande ${opKey} ${demand.temp}Â°C`));
  }
}

function stopCsPurifiedSource(ns) {
  if (!ns.csCorrection?.active) return;
  ns.csCorrection = { active: false, targetOp: null, targetTemp: 0, valve: 0 };
  if (!Object.values(ns.demands).some((x) => x.state === DEMAND_STATES.TRANSFERRING_CS)) {
    ns.tanks.CS.valveIn = 0;
  }
}

function ensurePidState(ns) {
  ns.pidGains = ns.pidGains || {};
  ns.pidRuntime = ns.pidRuntime || {};
  ["C1", "C2", "CS"].forEach((tid) => {
    ns.pidGains[tid] = ns.pidGains[tid] || makePidGains(tid === "CS" ? "Stockage doux" : DEFAULT_PID_GAINS.label, tid === "CS" ? { kp: 3.8, ki: 0.08, kd: 1.3 } : DEFAULT_PID_GAINS);
    ns.pidRuntime[tid] = ns.pidRuntime[tid] || makePidRuntime();
  });
}

function applyThermalPid(ns, tid, target, dt) {
  ensurePidState(ns);
  const t = ns.tanks[tid];
  const gains = ns.pidGains[tid] || DEFAULT_PID_GAINS;
  const rt = ns.pidRuntime[tid] || makePidRuntime();
  const error = target - t.temp;

  if (rt.target !== target) {
    rt.integral = 0;
    rt.lastError = error;
    rt.target = target;
  }

  rt.integral = clampNumber(rt.integral + error * dt, -450, 450);
  const derivative = (error - rt.lastError) / Math.max(dt, 0.1);
  rt.lastError = error;
  ns.pidRuntime[tid] = rt;

  const output = (gains.kp * error) + (gains.ki * rt.integral) + (gains.kd * derivative);
  const power = clampNumber(output, 0, 100);
  t.heaterOn = t.levelLow && power > 1;
  t.heaterPower = t.heaterOn ? Math.round(power) : 0;
  return t.heaterPower;
}

function simulateRegulationResponse({ startTemp, targetTemp, volume, kp, ki, kd, duration = 140, dt = 1 }) {
  let temp = numOr(startTemp, 20);
  const target = numOr(targetTemp, 75);
  const load = clampNumber(numOr(volume, 300) / 300, 0.45, 4);
  let integral = 0;
  let lastError = target - temp;
  let energy = 0;
  let iae = 0;
  let maxTemp = temp;
  const points = [];

  for (let t = 0; t <= duration; t += dt) {
    const error = target - temp;
    integral = clampNumber(integral + error * dt, -450, 450);
    const derivative = (error - lastError) / dt;
    lastError = error;
    const power = clampNumber((kp * error) + (ki * integral) + (kd * derivative), 0, 100);
    const heatGain = HEAT_RATE * (power / 100) * dt / load;
    const loss = Math.max(0, (temp - 20) * 0.0025 * dt);
    temp = clampNumber(temp + heatGain - loss, 0, 105);
    maxTemp = Math.max(maxTemp, temp);
    energy += power * dt / 60;
    iae += Math.abs(error) * dt;
    if (t % 2 === 0) {
      points.push({ t, temp: +temp.toFixed(2), power: +power.toFixed(1), target });
    }
  }

  const settlingPoint = points.find((point, index) =>
    Math.abs(point.temp - target) <= 1 &&
    points.slice(index).every((next) => Math.abs(next.temp - target) <= 1.2)
  );
  const settlingTime = settlingPoint ? settlingPoint.t : duration;
  const overshoot = Math.max(0, maxTemp - target);
  const score = iae + overshoot * 45 + settlingTime * 1.8 + energy * 1.2;

  return {
    points,
    metrics: {
      overshoot,
      settlingTime,
      energy,
      iae,
      score,
      finalTemp: temp,
    },
  };
}

// â”€â”€â”€ CS REFILL TRIGGER â€” called once on demand completion â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Prepares exactly (CS_MAX - cs.vol) litres on a free tank, no more.
function triggerCSRefill(ns, newAlarms) {
  const cs = ns.tanks.CS;
  if (cs.fault) return;

  const missing = CS_OP_MAX - cs.vol;
  if (missing < 10) return; // already essentially full

  const alreadyRefilling = ns.tanks.C1.csRefill || ns.tanks.C2.csRefill;
  if (alreadyRefilling) return; // a refill run is already queued

  const isFree = (tid) =>
    !ns.tanks[tid].fault &&
    !ns.tanks[tid].csRefill &&
    !Object.values(ns.demands).some(
      (x) => x.assignedTo === tid &&
        x.state !== DEMAND_STATES.DONE &&
        x.state !== DEMAND_STATES.NONE
    );

  const refillTank = isFree("C1") ? "C1" : isFree("C2") ? "C2" : null;
  if (!refillTank) return; // both tanks busy â€” skip for now

  // Exact volume needed, capped at the prep tank capacity
  const batchVol = Math.min(missing, C1_OP_MAX);

  const rt = ns.tanks[refillTank];
  rt.csRefill       = true;
  rt.csRefillTarget = batchVol;
  rt.setpoint       = cs.setpoint; // inherit CS temperature
  rt.state          = TANK_STATES.FILLING;
  cs.state          = TANK_STATES.FILLING;

  newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
    `CS recharge aprÃ¨s demande â€” ${refillTank} prÃ©pare exactement ${batchVol.toFixed(0)}L Ã  ${cs.setpoint}Â°C`));
}

// â”€â”€â”€ SIMULATION ENGINE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function simulateTick(state) {
  if (!state.running || state.emergency) return state;

  const ns = JSON.parse(JSON.stringify(state)); // deep clone
  const newAlarms = [];
  const dt = TICK_MS / 1000; // seconds per tick
  const autoMode = ns.mode === SYSTEM_MODES.AUTO;
  ensurePumpState(ns);
  ensurePidState(ns);

  ns.heartbeat = {
    ...(ns.heartbeat || { ok: true, pulse: false, count: 0, lostAlarmed: false }),
    pulse: !(ns.heartbeat?.pulse),
    count: (ns.heartbeat?.count || 0) + 1,
  };
  if (ns.opcua?.connected) {
    ns.opcua.lastSeen = new Date().toLocaleTimeString("fr-FR");
  }

  if (!ns.heartbeat.ok) {
    stopAllActuators(ns);
    ns.running = false;
    if (!ns.heartbeat.lostAlarmed) {
      ns.heartbeat.lostAlarmed = true;
      newAlarms.push(makeAlarm("SUPERVISION", ALARM_TYPES.CRITICAL, "CRITIQUE", "Perte heartbeat â€” passage en Ã©tat sÃ©curisÃ©"));
    }
    ns.alarms = [...newAlarms, ...ns.alarms].slice(0, 200);
    return ns;
  }

  Object.keys(ns.operators || {}).forEach((opKey) => {
    const op = ns.operators[opKey];
    if (op.state === OPERATOR_STATES.WORKING) {
      op.workProgress = Math.min(100, op.workProgress + 2);
      if (op.workProgress >= 100) {
        op.state = OPERATOR_STATES.DONE;
        op.available = true;
        op.batchesDone += 1;
        newAlarms.push(makeAlarm(opKey, ALARM_TYPES.INFO, "INFO", `${opKey} : travail opÃ©rateur terminÃ©`));
      }
    }
  });

  // â”€â”€ Per-tank physics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  ["C1", "C2", "CS"].forEach((tid) => {
    const t = ns.tanks[tid];
    if (t.fault) return;

    // Level sensors
    t.levelLow = t.vol >= t.opMaxVol * LEVEL_LOW_PCT;
    t.levelHigh = t.vol >= t.opMaxVol;

    // Mixer logic
    t.mixerOn = t.levelLow && !t.fault && (
      t.state === TANK_STATES.HEATING ||
      t.state === TANK_STATES.FILLING ||
      t.state === TANK_STATES.COOLING ||
      t.state === TANK_STATES.HOLDING ||
      t.state === TANK_STATES.READY ||
      t.state === TANK_STATES.TRANSFERRING ||
      t.state === TANK_STATES.APPROACHING
    );

    // Filling
    if (t.valveIn > 0) {
      const flowRate = FILL_RATE * (t.valveIn / 100);
      const dVol = Math.min(flowRate * dt, t.opMaxVol - t.vol);
      if (tid === "CS" && ns.csCorrection?.active && dVol > 0) {
        const sourceTemp = 20;
        const nextVol = Math.max(t.vol + dVol, 1);
        t.temp = ((t.temp * t.vol) + (sourceTemp * dVol)) / nextVol;
      }
      t.vol = Math.min(t.vol + dVol, t.opMaxVol);
      t.cumulIn += dVol;
      t.flowIn = flowRate * 60; // L/min
      if (t.vol >= t.opMaxVol) {
        t.valveIn = 0;
        if (tid === "CS") stopCsPurifiedSource(ns);
        t.flowIn = 0;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${tid} : niveau haut atteint â€” fermeture vanne d'entrÃ©e`));
      }
    } else {
      t.flowIn = 0;
    }

    // Heating
    if (t.heaterOn && t.levelLow) {
      const power = t.heaterPower / 100;
      t.temp = Math.min(t.temp + HEAT_RATE * power * dt, 99);
    }

    // Cooling if overtemp
    if (t.temp > t.setpoint + 2) {
      if (!t.alarmHighTemp) {
        t.alarmHighTemp = true;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${tid} : tempÃ©rature haute â€” ${t.temp.toFixed(1)}Â°C > consigne+2Â°C`));
      }
      t.temp = Math.max(t.temp - COOL_RATE * dt, t.setpoint);
    } else {
      t.alarmHighTemp = false;
    }

    // Low level alarm
    if (!t.levelLow && t.vol > 0) {
      if (!t.alarmLowLevel) {
        t.alarmLowLevel = true;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${tid} : niveau insuffisant â€” chauffage interdit`));
      }
      t.heaterOn = false;
      t.heaterPower = 0;
    } else {
      t.alarmLowLevel = false;
    }

    // High level alarm
    if (t.levelHigh && !t.alarmHighLevel) {
      t.alarmHighLevel = true;
      newAlarms.push(makeAlarm(tid, ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${tid} : niveau haut â€” arrÃªt remplissage`));
    } else if (!t.levelHigh) {
      t.alarmHighLevel = false;
    }

    // Pressure simulation
    t.pressure = 2.3 + (t.vol / t.maxVol) * 0.8 + (t.heaterPower / 100) * 0.4 + (Math.random() * 0.1);
    if (t.pressure > 4.5 && !t.alarmOverPressure) {
      t.alarmOverPressure = true;
      t.fault = true;
      t.faultMsg = "Surpression";
      t.heaterOn = false;
      t.heaterPower = 0;
      t.valveIn = 0;
      t.valveOut = 0;
      newAlarms.push(makeAlarm(tid, ALARM_TYPES.CRITICAL, "CRITIQUE", `${tid} : SURPRESSION â€” cuve arrÃªtÃ©e`));
      if (tid === "CS") applyCsC1StopInterlock(ns, newAlarms, "surpression CS");
    }

    // Outflow
    if (t.valveOut > 0) {
      const outRate = FILL_RATE * (t.valveOut / 100);
      const dOut = Math.min(outRate * dt, t.vol);
      t.vol = Math.max(t.vol - dOut, 0);
      t.cumulOut += dOut;
      t.flowOut = outRate * 60;
    } else {
      t.flowOut = 0;
    }
  });

  if (ns.csCorrection?.active && ns.tanks.CS.temp <= ns.csCorrection.targetTemp + 1) {
    const targetOp = ns.csCorrection.targetOp || "OP";
    const targetTemp = ns.csCorrection.targetTemp;
    stopCsPurifiedSource(ns);
    newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
      `Source purifiÃ©e CS arrÃªtÃ©e â€” tempÃ©rature compatible pour ${targetOp} (${ns.tanks.CS.temp.toFixed(1)}Â°C / consigne ${targetTemp}Â°C)`));
  }

  if (autoMode) {
  // â”€â”€ State machine for C1/C2 (preparation) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  ["C1", "C2"].forEach((tid) => {
    const t = ns.tanks[tid];
    if (t.fault) { t.state = TANK_STATES.FAULT; return; }
    if (t.csRefill) return; // handled by CS refill batch handler below

    // Find demand assigned to this tank
    const demandKey = Object.keys(ns.demands).find(
      (k) => ns.demands[k].assignedTo === tid &&
        [DEMAND_STATES.ASSIGNED_C1, DEMAND_STATES.ASSIGNED_C2, DEMAND_STATES.PREPARING, DEMAND_STATES.READY, DEMAND_STATES.TRANSFERRING_CS, DEMAND_STATES.DISTRIBUTING].includes(ns.demands[k].state)
    );

    if (!demandKey) {
      if (t.vol === 0) t.state = TANK_STATES.IDLE;
      else t.state = TANK_STATES.HOLDING;
      t.heaterOn = false;
      t.heaterPower = 0;
      t.valveIn = 0;
      if (tid === "C2" && ns.bypassPos === 2) ns.bypassPos = 1;
      return;
    }

    const d = ns.demands[demandKey];

    if (d.state === DEMAND_STATES.ASSIGNED_C1 || d.state === DEMAND_STATES.ASSIGNED_C2) {
      // Start filling
      t.state = TANK_STATES.FILLING;
      t.setpoint = d.temp;
      if (t.vol < d.vol) {
        t.valveIn = pumpOpening(ns, `${tid}_IN`);
        d.state = DEMAND_STATES.PREPARING;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${tid} : remplissage dÃ©marrÃ© â€” cible ${d.vol}L Ã  ${d.temp}Â°C`));
      }
    }

    if (d.state === DEMAND_STATES.PREPARING) {
      if (t.vol < d.vol) {
        t.valveIn = pumpOpening(ns, `${tid}_IN`);
        t.state = TANK_STATES.FILLING;
      } else {
        t.valveIn = 0;
        if (t.levelLow) applyThermalPid(ns, tid, d.temp, dt);
        if (t.temp < d.temp - 2) {
          t.state = TANK_STATES.HEATING;
        } else if (t.temp >= d.temp - 2 && t.temp <= d.temp + 2) {
          t.state = TANK_STATES.APPROACHING;
        }
        if (t.temp >= d.temp - 2 && t.temp <= d.temp + 2 && t.vol >= d.vol) {
          applyThermalPid(ns, tid, d.temp, dt);
          t.state = TANK_STATES.READY;
          d.state = DEMAND_STATES.READY;
          newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${tid} : eau prÃªte â€” ${t.vol.toFixed(0)}L Ã  ${t.temp.toFixed(1)}Â°C`));
        }
      }
    }

    if (d.state === DEMAND_STATES.READY) {
      if (d.route === "CS" || tid === "C1") {
        d.route = "CS";
        d.state = DEMAND_STATES.TRANSFERRING_CS;
        t.state = TANK_STATES.TRANSFERRING;
        const opening = transferOpening(ns, tid);
        t.valveOut = opening;
        ns.tanks.CS.valveIn = opening;
        if (tid === "C2") ns.bypassPos = 1;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${tid} : transfert vers CS dÃ©marrÃ© pour ${demandKey}`));
      } else {
        if (ns.bypassFault) {
          d.waitReason = "Bypass C2 en dÃ©faut â€” distribution directe bloquÃ©e";
          t.valveOut = 0;
          return;
        }
        d.route = "OP";
        d.state = DEMAND_STATES.DISTRIBUTING;
        t.state = TANK_STATES.DISTRIBUTING;
        if (tid === "C2") ns.bypassPos = 2;
        const valveKey = demandKey === "OP1" ? "valveOP1" : "valveOP2";
        const flowKey = demandKey === "OP1" ? "flowSetOP1" : "flowSetOP2";
        const opening = Math.min(pumpOpening(ns, `${tid}_OUT`), pumpOpening(ns, demandKey), ns[flowKey]);
        ns[valveKey] = opening;
        t.valveOut = opening;
        ns.operators[demandKey].state = OPERATOR_STATES.RECEIVING;
        ns.operators[demandKey].available = false;
        ns.operators[demandKey].activeSeq = d.seq;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${tid} : distribution directe vers ${demandKey} dÃ©marrÃ©e via bypass`));
      }
    }

    if (d.state === DEMAND_STATES.TRANSFERRING_CS) {
      const cs = ns.tanks.CS;
      t.state = TANK_STATES.TRANSFERRING;
      const opening = transferOpening(ns, tid);
      t.valveOut = opening;
      cs.valveIn = opening;
      if (tid === "C2") ns.bypassPos = 1;
      if (t.vol <= 5 || cs.vol >= CS_OP_MAX * 0.98) {
        t.valveOut = 0;
        cs.valveIn = 0;
        t.heaterOn = false;
        t.heaterPower = 0;
        t.state = TANK_STATES.IDLE;
        d.assignedTo = "CS";
        d.route = "CS";
        d.state = DEMAND_STATES.PENDING;
        d.waitReason = "Lot reÃ§u â€” attente conformitÃ© CS";
        cs.setpoint = d.temp;
        cs.state = TANK_STATES.HOLDING;
        newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO", `${demandKey} : lot reÃ§u dans CS â€” vÃ©rification volume/tempÃ©rature`));
      }
    }

    if (d.state === DEMAND_STATES.DISTRIBUTING && d.route === "OP") {
      t.state = TANK_STATES.DISTRIBUTING;
      const valveKey = demandKey === "OP1" ? "valveOP1" : "valveOP2";
      const flowKey = demandKey === "OP1" ? "flowSetOP1" : "flowSetOP2";
      const pressureKey = demandKey === "OP1" ? "pressureOP1" : "pressureOP2";
      // Sync valve to live flowSet (user can adjust mid-distribution)
      const opening = Math.min(pumpOpening(ns, `${tid}_OUT`), pumpOpening(ns, demandKey), ns[flowKey]);
      ns[valveKey] = opening;
      t.valveOut = opening;
      ns[pressureKey] = 2.0 + (opening / 100) * 0.8 + Math.random() * 0.1;
      d.volDelivered += t.flowOut * dt / 60;
      d.tempDelivered = t.temp;
      if (d.volDelivered >= d.vol * 0.98) {
        t.valveOut = 0;
        ns[valveKey] = 0;
        ns[pressureKey] = 0;
        if (tid === "C2") ns.bypassPos = 1;
        d.state = DEMAND_STATES.DONE;
        t.state = TANK_STATES.IDLE;
        t.heaterOn = false;
        t.heaterPower = 0;
        ns.operators[demandKey].state = OPERATOR_STATES.RECEIVED;
        ns.operators[demandKey].available = false;
        ns.operators[demandKey].lastVol = d.vol;
        ns.operators[demandKey].lastTemp = d.tempDelivered;
        newAlarms.push(makeAlarm(tid, ALARM_TYPES.INFO, "INFO", `${demandKey} : demande terminÃ©e â€” ${d.vol}L fournis`));
        // Trigger precise CS top-up now that a demand has been served
        triggerCSRefill(ns, newAlarms);
      }
    }
  });

  // â”€â”€ CS state machine â€” temperature hold only (refill triggered by demand completion) â”€â”€
  {
    const cs = ns.tanks.CS;
    if (!cs.fault) {
      if (cs.vol > 0 && cs.levelLow) {
        if (cs.temp < cs.setpoint - 2) {
          applyThermalPid(ns, "CS", cs.setpoint, dt);
          if (cs.state !== TANK_STATES.FILLING && cs.state !== TANK_STATES.DISTRIBUTING && cs.state !== TANK_STATES.TRANSFERRING)
            cs.state = TANK_STATES.HEATING;
        } else if (cs.temp >= cs.setpoint - 2 && cs.temp <= cs.setpoint + 2) {
          applyThermalPid(ns, "CS", cs.setpoint, dt);
          if (cs.state !== TANK_STATES.FILLING && cs.state !== TANK_STATES.DISTRIBUTING && cs.state !== TANK_STATES.TRANSFERRING)
            cs.state = TANK_STATES.HOLDING;
        }
      }
      if (cs.vol === 0) cs.state = TANK_STATES.IDLE;
    }
  }

  // â”€â”€ CS refill batch handler (runs on C1/C2 when csRefill=true) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  ["C1", "C2"].forEach((tid) => {
    const t = ns.tanks[tid];
    if (!t.csRefill || t.fault) return;

    const cs = ns.tanks.CS;
    const target = t.csRefillTarget || C1_OP_MAX * 0.8;

    // Step 1: fill to target volume
    if (t.vol < target) {
      t.valveIn = pumpOpening(ns, `${tid}_IN`);
      t.state = TANK_STATES.FILLING;
      return;
    }
    t.valveIn = 0;

    // Step 2: heat to CS setpoint
    if (t.levelLow && t.temp < t.setpoint - 2) {
      applyThermalPid(ns, tid, t.setpoint, dt);
      t.state = TANK_STATES.HEATING;
      return;
    }

    // Step 3: temp reached â€” transfer to CS
    if (t.temp >= t.setpoint - 2 && t.vol > 0) {
      applyThermalPid(ns, tid, t.setpoint, dt);
      t.state = TANK_STATES.TRANSFERRING;
      const opening = transferOpening(ns, tid);
      t.valveOut = opening;
      cs.valveIn  = opening;

      // Drain prep tank into CS
      if (t.vol <= 5 || cs.vol >= CS_OP_MAX * 0.98) {
        // Transfer complete
        t.valveOut  = 0;
        cs.valveIn  = 0;
        t.heaterOn  = false;
        t.heaterPower = 0;
        t.csRefill  = false;
        t.csRefillTarget = 0;
        t.state     = TANK_STATES.IDLE;
        cs.state    = TANK_STATES.HOLDING;
        newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
          `CS rechargÃ© â€” ${cs.vol.toFixed(0)}L disponibles Ã  ${cs.temp.toFixed(1)}Â°C`));
      }
    }
  });

  // â”€â”€ Demand assignment logic â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  Object.keys(ns.demands)
    .sort((a, b) => (ns.demands[a].seq || 0) - (ns.demands[b].seq || 0))
    .forEach((opKey) => {
    const d = ns.demands[opKey];
    if (d.state === DEMAND_STATES.PENDING) {
      const cs = ns.tanks.CS;

      // â”€â”€ Priority: CS direct dispatch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      // Conditions: CS not in fault, enough volume, temperature within Â±2Â°C
      const csTempOk = Math.abs(cs.temp - d.temp) <= 2;
      const csVolOk  = cs.vol >= d.vol * 1.05; // keep a 5% buffer in CS
      const committedCSVol = Object.entries(ns.demands)
        .filter(([k, x]) => k !== opKey && x.assignedTo === "CS" && isDemandActive(x))
        .reduce((sum, [, x]) => sum + Math.max(x.vol - x.volDelivered, 0), 0);
      const otherCsDemandCompatible = Object.entries(ns.demands)
        .filter(([k, x]) => k !== opKey && x.assignedTo === "CS" && isDemandActive(x))
        .every(([, x]) => tempCompatible(x.temp, d.temp));
      const csBusyReceiving = csReceivingWater(ns);
      const csReady  = !csBusyReceiving && otherCsDemandCompatible && csCanServe(ns, { ...d, vol: d.vol + committedCSVol });
      const sourceCanRun = !csBusyReceiving || ns.csCorrection?.targetOp === opKey;
      const csHotForDemand = sourceCanRun && !csHasProblem(ns) && cs.vol >= d.vol * 1.05 && cs.temp > d.temp + 2;

      if (csReady) {
        d.assignedTo = "CS";
        d.route = "CS";
        d.state = DEMAND_STATES.DISTRIBUTING;
        d.waitReason = "";
        const valveKey   = opKey === "OP1" ? "valveOP1" : "valveOP2";
        const flowKey    = opKey === "OP1" ? "flowSetOP1" : "flowSetOP2";
        const opening = Math.min(pumpOpening(ns, "CS_OUT"), pumpOpening(ns, opKey), ns[flowKey]);
        ns[valveKey] = opening;
        cs.valveOut  = Math.max(cs.valveOut, opening);
        cs.state     = TANK_STATES.DISTRIBUTING;
        newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
          `CS â†’ ${opKey} direct : ${d.vol}L Ã  ${cs.temp.toFixed(1)}Â°C (Â±2Â°C conforme) â€” sans prÃ©paration`));
        return;
      }

      if (csHotForDemand) {
        startCsPurifiedSource(ns, d, opKey, newAlarms);
        return;
      }

      if (d.assignedTo === "CS" && d.route === "CS") {
        cs.setpoint = d.temp;
        if (cs.temp > d.temp + 2) {
          startCsPurifiedSource(ns, d, opKey, newAlarms);
        } else {
          d.waitReason = csBusyReceiving ? "CS en remplissage â€” distribution bloquÃ©e" : "CS en ajustement volume/tempÃ©rature";
        }
        return;
      }

      // â”€â”€ Fallback: assign a preparation tank â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      const c1free = prepTankFree(ns, "C1");
      const c2free = prepTankFree(ns, "C2");
      const hasOlderActiveDemand = Object.values(ns.demands).some((x) => x.seq < d.seq && isDemandActive(x));
      const csProblem = csHasProblem(ns);
      const canUseBypassDirect = c2free && !ns.bypassFault && d.vol <= C2_OP_MAX && csProblem;

      if (d.vol > C1_OP_MAX && d.vol > C2_OP_MAX) {
        d.waitReason = "Volume supÃ©rieur Ã  un lot de prÃ©paration (300L) â€” attente CS";
        cs.setpoint = d.temp;
        triggerCSRefill(ns, newAlarms);
        return;
      }

      if (canUseBypassDirect) {
        d.assignedTo = "C2";
        d.route = "OP";
        d.state = DEMAND_STATES.ASSIGNED_C2;
        d.waitReason = "";
        ns.bypassPos = 2;
        const reason = hasOlderActiveDemand ? "demandes multiples + problÃ¨me CS" : "demande unique + problÃ¨me CS";
        newAlarms.push(makeAlarm("C2", ALARM_TYPES.INFO, "INFO", `C2 affectÃ©e Ã  ${opKey} â€” secours bypass autorisÃ© : ${reason}`));
      } else if (csProblem && !ns.bypassFault) {
        d.waitReason = c2free
          ? "CS indisponible â€” attente condition bypass C2"
          : "CS indisponible â€” attente C2 libre pour bypass";
      } else if (csProblem && ns.bypassFault) {
        d.waitReason = "CS indisponible et bypass C2 en dÃ©faut â€” demande en attente";
        newAlarms.push(makeAlarm("C2", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${opKey} : bypass impossible â€” CS indisponible et bypass en dÃ©faut`));
      } else if (c1free) {
        d.assignedTo = "C1";
        d.route = "CS";
        d.state = DEMAND_STATES.ASSIGNED_C1;
        d.waitReason = "";
        newAlarms.push(makeAlarm("C1", ALARM_TYPES.INFO, "INFO", `C1 affectÃ©e Ã  ${opKey} â€” prÃ©paration ${d.vol}L Ã  ${d.temp}Â°C puis transfert CS`));
      } else if (c2free) {
        d.assignedTo = "C2";
        d.route = "CS";
        ns.bypassPos = d.route === "OP" ? 2 : 1;
        d.state = DEMAND_STATES.ASSIGNED_C2;
        d.waitReason = "";
        newAlarms.push(makeAlarm("C2", ALARM_TYPES.INFO, "INFO", `C2 affectÃ©e Ã  ${opKey} â€” transfert CS`));
      } else if (ns.tanks.C1.fault && ns.tanks.C2.fault) {
        d.state = DEMAND_STATES.REJECTED;
        newAlarms.push(makeAlarm(opKey, ALARM_TYPES.CRITICAL, "CRITIQUE", `${opKey} : demande refusÃ©e â€” toutes cuves en dÃ©faut`));
      }
      // else stays PENDING (both busy)
    }

    // â”€â”€ CS direct distribution tick â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    // Handles demands that were dispatched directly from CS (assignedTo="CS")
    if (d.state === DEMAND_STATES.DISTRIBUTING && d.assignedTo === "CS") {
      const cs = ns.tanks.CS;
      const valveKey   = opKey === "OP1" ? "valveOP1" : "valveOP2";
      const flowKey    = opKey === "OP1" ? "flowSetOP1" : "flowSetOP2";
      const pressureKey = opKey === "OP1" ? "pressureOP1" : "pressureOP2";
      if (csReceivingWater(ns)) {
        ns[valveKey] = 0;
        cs.valveOut = 0;
        ns[pressureKey] = 0;
        d.waitReason = "Distribution CS en pause : remplissage/transfert CS actif";
        return;
      }
      d.waitReason = "";
      const opening = Math.min(pumpOpening(ns, "CS_OUT"), pumpOpening(ns, opKey), ns[flowKey]);
      ns[valveKey]  = opening;
      cs.valveOut   = Math.max(cs.valveOut, opening);
      cs.state      = TANK_STATES.DISTRIBUTING;
      ns.operators[opKey].state = OPERATOR_STATES.RECEIVING;
      ns.operators[opKey].available = false;
      ns.operators[opKey].activeSeq = d.seq;
      ns[pressureKey] = 2.0 + (opening / 100) * 0.8 + Math.random() * 0.1;
      d.volDelivered += cs.flowOut * dt / 60;
      d.tempDelivered = cs.temp;
      if (d.volDelivered >= d.vol * 0.98) {
        ns[valveKey]    = 0;
        cs.valveOut     = 0;
        ns[pressureKey] = 0;
        d.state = DEMAND_STATES.DONE;
        cs.state = TANK_STATES.HOLDING;
        ns.operators[opKey].state = OPERATOR_STATES.RECEIVED;
        ns.operators[opKey].available = false;
        ns.operators[opKey].lastVol = d.vol;
        ns.operators[opKey].lastTemp = d.tempDelivered;
        newAlarms.push(makeAlarm("CS", ALARM_TYPES.INFO, "INFO",
          `${opKey} : demande terminÃ©e (CS direct) â€” ${d.vol}L fournis Ã  ${d.tempDelivered.toFixed(1)}Â°C`));
        // CS just dispensed water â€” trigger precise top-up
        triggerCSRefill(ns, newAlarms);
      }
    }
  });

  }

  applyManualPumpOverrides(ns, newAlarms);

  // â”€â”€ Trend data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  ns.tickCount += 1;
  if (ns.tickCount % 2 === 0) {
    const point = {
      t: ns.tickCount / 2,
      tempC1: +ns.tanks.C1.temp.toFixed(1),
      tempC2: +ns.tanks.C2.temp.toFixed(1),
      tempCS: +ns.tanks.CS.temp.toFixed(1),
      levelC1: +((ns.tanks.C1.vol / C1_MAX) * 100).toFixed(1),
      levelC2: +((ns.tanks.C2.vol / C2_MAX) * 100).toFixed(1),
      levelCS: +((ns.tanks.CS.vol / CS_MAX) * 100).toFixed(1),
      powerC1: ns.tanks.C1.heaterPower,
      powerC2: ns.tanks.C2.heaterPower,
    };
    ns.trendData = [...ns.trendData.slice(-HISTORY_LEN), point];
  }

  // â”€â”€ Append new alarms â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  ns.alarms = [...newAlarms, ...ns.alarms].slice(0, 200);

  return ns;
}

// â”€â”€â”€ CSS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function createNoiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createAudioRig() {
  if (typeof window === "undefined") return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;

  const ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  const waterGain = ctx.createGain();
  waterGain.gain.value = 0;
  const waterFilter = ctx.createBiquadFilter();
  waterFilter.type = "lowpass";
  waterFilter.frequency.value = 650;
  const waterNoise = ctx.createBufferSource();
  waterNoise.buffer = createNoiseBuffer(ctx);
  waterNoise.loop = true;
  waterNoise.connect(waterFilter);
  waterFilter.connect(waterGain);
  waterGain.connect(master);
  waterNoise.start();

  const pumpGain = ctx.createGain();
  pumpGain.gain.value = 0;
  const pumpOsc = ctx.createOscillator();
  pumpOsc.type = "sawtooth";
  pumpOsc.frequency.value = 86;
  pumpOsc.connect(pumpGain);
  pumpGain.connect(master);
  pumpOsc.start();

  const alarmGain = ctx.createGain();
  alarmGain.gain.value = 0;
  const alarmOsc = ctx.createOscillator();
  alarmOsc.type = "square";
  alarmOsc.frequency.value = 720;
  alarmOsc.connect(alarmGain);
  alarmGain.connect(master);
  alarmOsc.start();

  return { ctx, waterGain, pumpGain, alarmGain };
}

function setAudioGain(rig, gainNode, value) {
  if (!rig || !gainNode) return;
  gainNode.gain.setTargetAtTime(value, rig.ctx.currentTime, 0.08);
}

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Barlow:wght@400;500;600;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg0: #0a0e14;
    --bg1: #0f1520;
    --bg2: #151d2e;
    --bg3: #1c2640;
    --border: #1f3050;
    --accent: #00c8ff;
    --accent2: #0088aa;
    --green: #00e676;
    --amber: #ffab00;
    --red: #ff3d3d;
    --text: #c8d8e8;
    --muted: #4a6080;
    --mono: 'Share Tech Mono', monospace;
    --sans: 'Barlow', sans-serif;
  }
  body { background: var(--bg0); color: var(--text); font-family: var(--sans); font-size: 14px; overflow-x: hidden; }
  .app { display: flex; flex-direction: column; min-height: 100vh; }

  /* NAV */
  .nav { display: flex; align-items: center; gap: 0; background: var(--bg1); border-bottom: 1px solid var(--border); padding: 0 16px; height: 52px; position: sticky; top: 0; z-index: 100; }
  .nav-logo { font-family: var(--mono); color: var(--accent); font-size: 13px; letter-spacing: 2px; margin-right: 24px; white-space: nowrap; }
  .nav-logo small { display: block; font-size: 9px; color: var(--muted); letter-spacing: 1px; margin-top: 2px; }
  .nav-tabs { display: flex; gap: 0; flex: 1; }
  .nav-tab { padding: 0 16px; height: 52px; display: flex; align-items: center; font-size: 12px; font-weight: 600; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); cursor: pointer; border-bottom: 2px solid transparent; transition: all 0.15s; white-space: nowrap; }
  .nav-tab:hover { color: var(--text); }
  .nav-tab.active { color: var(--accent); border-bottom-color: var(--accent); }
  .nav-right { display: flex; align-items: center; gap: 12px; margin-left: auto; }
  .btn-estop { background: var(--red); color: #fff; border: none; padding: 6px 14px; font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: 1px; cursor: pointer; border-radius: 3px; }
  .btn-start { background: var(--green); color: #000; border: none; padding: 6px 14px; font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: 1px; cursor: pointer; border-radius: 3px; }
  .btn-nav { border: 1px solid var(--border); background: var(--bg0); color: var(--text); padding: 6px 10px; font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: 1px; cursor: pointer; border-radius: 3px; white-space: nowrap; }
  .btn-nav.on { border-color: var(--green); color: var(--green); background: rgba(0,230,118,0.08); }
  .btn-nav.warn { border-color: var(--amber); color: var(--amber); background: rgba(255,171,0,0.08); }
  .btn-nav.danger { border-color: var(--red); color: var(--red); background: rgba(255,61,61,0.12); }
  .status-pill { font-family: var(--mono); font-size: 11px; padding: 3px 10px; border-radius: 2px; }
  .status-pill.on { background: rgba(0,230,118,0.15); color: var(--green); border: 1px solid var(--green); }
  .status-pill.warn { background: rgba(255,171,0,0.14); color: var(--amber); border: 1px solid var(--amber); }
  .status-pill.off { background: rgba(255,61,61,0.15); color: var(--red); border: 1px solid var(--red); }
  .status-pill.estop { background: rgba(255,61,61,0.3); color: var(--red); border: 1px solid var(--red); animation: blink 0.5s infinite; }
  .station-pill { font-family: var(--mono); font-size: 11px; padding: 5px 10px; border-radius: 3px; border: 1px solid var(--accent); background: rgba(0,200,255,0.08); color: var(--accent); white-space: nowrap; }

  /* PAGE */
  .page { flex: 1; padding: 16px; }

  /* GRID HELPERS */
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }

  /* PANEL */
  .panel { background: var(--bg1); border: 1px solid var(--border); border-radius: 4px; }
  .panel-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--border); }
  .panel-title { font-family: var(--mono); font-size: 11px; letter-spacing: 2px; color: var(--accent); text-transform: uppercase; }
  .panel-body { padding: 12px 14px; }

  /* SYNOPTIC */
  .synoptic-wrap { position: relative; width: 100%; background: var(--bg1); border: 1px solid var(--border); border-radius: 4px; overflow: hidden; }
  .synoptic-svg { width: 100%; height: auto; display: block; }

  /* TANK CARD */
  .tank-card { background: var(--bg2); border: 1px solid var(--border); border-radius: 4px; padding: 12px; }
  .tank-card.fault { border-color: var(--red); }
  .tank-name { font-family: var(--mono); font-size: 13px; color: var(--accent); letter-spacing: 2px; margin-bottom: 8px; }
  .tank-state { font-size: 11px; font-weight: 600; letter-spacing: 1px; margin-bottom: 10px; }
  .tank-level-bar-wrap { background: var(--bg0); border: 1px solid var(--border); border-radius: 2px; height: 8px; margin-bottom: 6px; overflow: hidden; }
  .tank-level-bar { height: 100%; border-radius: 2px; transition: width 0.5s; }
  .tank-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px; }
  .tank-row .label { color: var(--muted); }
  .tank-row .value { font-family: var(--mono); color: var(--text); }
  .tank-row .value.hot { color: var(--amber); }
  .tank-row .value.ok { color: var(--green); }
  .tank-row .value.err { color: var(--red); }
  .indicator-row { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
  .indicator { font-size: 10px; font-weight: 600; padding: 2px 7px; border-radius: 2px; letter-spacing: 0.5px; }
  .indicator.on { background: rgba(0,230,118,0.15); color: var(--green); border: 1px solid rgba(0,230,118,0.3); }
  .indicator.off { background: rgba(74,96,128,0.2); color: var(--muted); border: 1px solid var(--border); }
  .indicator.warn { background: rgba(255,171,0,0.15); color: var(--amber); border: 1px solid rgba(255,171,0,0.3); }
  .indicator.err { background: rgba(255,61,61,0.15); color: var(--red); border: 1px solid rgba(255,61,61,0.3); }

  /* HMI LED PANEL */
  .hmi-panel { background: var(--bg1); border: 1px solid var(--border); border-radius: 4px; padding: 10px 14px; display: grid; grid-template-columns: 210px 1fr auto; gap: 12px; align-items: center; }
  .hmi-head { display: flex; align-items: center; gap: 10px; }
  .hmi-mode { font-family: var(--mono); font-size: 10px; padding: 2px 7px; border-radius: 2px; border: 1px solid var(--border); }
  .hmi-mode.auto { color: var(--green); border-color: var(--green); background: rgba(0,230,118,0.08); }
  .hmi-mode.manual { color: var(--amber); border-color: var(--amber); background: rgba(255,171,0,0.08); }
  .hmi-led-grid { display: grid; grid-template-columns: repeat(4, minmax(115px, 1fr)); gap: 6px 12px; }
  .hmi-led-row { display: flex; align-items: center; gap: 7px; color: var(--text); font-size: 11px; white-space: nowrap; }
  .led-dot { width: 11px; height: 11px; border-radius: 50%; display: inline-block; background: #1f3050; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.08); }
  .led-dot.on { background: var(--green); box-shadow: 0 0 10px rgba(0,230,118,0.65); }
  .led-dot.warn { background: var(--amber); box-shadow: 0 0 10px rgba(255,171,0,0.65); }
  .led-dot.err { background: var(--red); box-shadow: 0 0 10px rgba(255,61,61,0.65); }
  .led-dot.purple { background: #b468ff; box-shadow: 0 0 10px rgba(180,104,255,0.65); }
  .led-dot.off { background: #24324a; opacity: 0.65; }
  .hmi-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
  .hmi-message { font-size: 11px; color: var(--muted); font-family: var(--mono); white-space: nowrap; }
  .role-select { background: var(--bg0); border: 1px solid var(--border); color: var(--text); border-radius: 3px; padding: 5px 8px; font-family: var(--mono); font-size: 11px; }
  .hmi-role-page { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 12px; }
  .hmi-window .panel-body { display: flex; flex-direction: column; gap: 12px; }
  .hmi-role-tools { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .hmi-status-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
  .hmi-status-card { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; min-height: 92px; }
  .hmi-small { color: var(--muted); font-size: 11px; margin-top: 4px; }
  .hmi-warn { color: var(--amber); font-family: var(--mono); font-size: 11px; margin-top: 5px; }
  .hmi-form-grid { display: grid; grid-template-columns: minmax(120px, 0.4fr) minmax(120px, 0.4fr) auto; gap: 10px; align-items: end; }
  .hmi-message-box { background: var(--bg0); border: 1px solid var(--border); border-radius: 3px; padding: 10px; }
  .hmi-message-box textarea { width: 100%; min-height: 70px; resize: vertical; background: var(--bg1); border: 1px solid var(--border); color: var(--text); padding: 8px 10px; border-radius: 2px; font-family: var(--sans); margin: 6px 0; }
  .hmi-ticket-list { display: flex; flex-direction: column; gap: 8px; }
  .hmi-ticket { background: var(--bg2); border: 1px solid var(--border); border-left: 3px solid var(--amber); border-radius: 3px; padding: 9px 10px; font-size: 12px; }
  .hmi-ticket.answered { border-left-color: var(--green); }
  .hmi-ticket-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 6px; }
  .hmi-response { color: var(--green); font-family: var(--mono); font-size: 11px; margin-top: 6px; }
  .hmi-reply-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
  .hmi-reply-input { width: min(100%, 320px); }
  .pump-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; }
  .pump-control { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 9px; }
  .pump-control.forced { border-color: rgba(255,171,0,0.55); background: rgba(255,171,0,0.06); }
  .pump-control-head { display: flex; justify-content: space-between; gap: 8px; align-items: center; margin-bottom: 6px; }
  .pump-name { font-family: var(--mono); font-size: 11px; color: var(--accent); }
  .pump-value { font-family: var(--mono); font-size: 12px; color: var(--amber); }
  .pump-real-row { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: 11px; margin-bottom: 7px; }
  .pump-mode { margin-left: auto; font-family: var(--mono); font-size: 10px; border: 1px solid var(--border); border-radius: 2px; padding: 1px 5px; color: var(--muted); }
  .pump-mode.forced { color: var(--amber); border-color: rgba(255,171,0,0.45); }
  .pump-mode.auto { color: var(--green); border-color: rgba(0,230,118,0.35); }
  .pump-actions { display: grid; grid-template-columns: 30px 1fr 30px; gap: 6px; align-items: center; }
  .pump-actions input { width: 100%; }
  .pump-command-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
  .pump-btn { height: 26px; border: 1px solid var(--border); background: var(--bg0); color: var(--text); border-radius: 2px; cursor: pointer; font-family: var(--mono); }
  .pump-btn:hover { border-color: var(--accent2); color: var(--accent); }
  .alarm-led-panel { background: var(--bg1); border: 1px solid var(--border); border-radius: 4px; padding: 10px 14px; }
  .alarm-led-groups { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; margin-top: 10px; }
  .alarm-led-group { background: var(--bg0); border: 1px solid var(--border); border-radius: 3px; padding: 10px; }
  .alarm-led-title { font-family: var(--mono); color: var(--muted); font-size: 11px; letter-spacing: 1px; margin-bottom: 8px; text-transform: uppercase; }
  .alarm-led-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 6px 12px; }
  .operator-hmi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .operator-card { background: var(--bg2); border: 1px solid var(--border); border-radius: 4px; padding: 14px; }
  .operator-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
  .operator-state { display: flex; align-items: center; gap: 8px; color: var(--text); font-size: 12px; font-family: var(--mono); }
  .operator-metrics { background: var(--bg0); border: 1px solid var(--border); border-radius: 3px; padding: 8px 10px; margin-bottom: 10px; }
  .operator-progress { height: 7px; background: var(--bg0); border: 1px solid var(--border); border-radius: 2px; overflow: hidden; margin-bottom: 10px; }
  .operator-progress > div { height: 100%; background: var(--green); transition: width 0.5s; }
  .operator-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

  /* DEMAND PANEL */
  .op-panel { background: var(--bg2); border: 1px solid var(--border); border-radius: 4px; padding: 14px; }
  .op-title { font-family: var(--mono); font-size: 12px; color: var(--accent); letter-spacing: 2px; margin-bottom: 12px; }
  .form-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .form-label { font-size: 11px; color: var(--muted); width: 110px; flex-shrink: 0; }
  .form-input { background: var(--bg0); border: 1px solid var(--border); color: var(--text); padding: 5px 10px; font-family: var(--mono); font-size: 13px; border-radius: 2px; width: 90px; }
  .form-input:focus { outline: none; border-color: var(--accent2); }
  .btn-primary { background: var(--accent2); color: #fff; border: none; padding: 7px 16px; font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: 1px; cursor: pointer; border-radius: 2px; transition: background 0.15s; }
  .btn-primary:hover { background: var(--accent); color: #000; }
  .btn-primary:disabled { background: var(--muted); cursor: not-allowed; }
  .demand-state { margin-top: 12px; padding: 8px 12px; background: var(--bg0); border-left: 3px solid var(--accent); font-size: 12px; }
  .demand-state .ds-label { color: var(--muted); font-size: 11px; margin-bottom: 3px; }
  .demand-state .ds-value { font-family: var(--mono); color: var(--accent); }
  .demand-state .ds-value.ready { color: var(--green); }
  .demand-state .ds-value.done { color: var(--muted); }
  .demand-state .ds-value.rejected { color: var(--red); }
  .demand-state .ds-value.dist { color: var(--amber); }

  /* ALARMS */
  .alarm-list { max-height: 420px; overflow-y: auto; }
  .alarm-row { display: flex; gap: 10px; align-items: flex-start; padding: 8px 12px; border-bottom: 1px solid var(--border); font-size: 12px; }
  .alarm-row:hover { background: var(--bg2); }
  .alarm-row.acked { opacity: 0.5; }
  .alarm-time { font-family: var(--mono); color: var(--muted); font-size: 11px; white-space: nowrap; }
  .alarm-equip { font-family: var(--mono); font-size: 11px; color: var(--accent); width: 40px; flex-shrink: 0; }
  .alarm-badge { font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 2px; letter-spacing: 0.5px; white-space: nowrap; }
  .alarm-badge.CRITIQUE { background: rgba(255,61,61,0.2); color: var(--red); }
  .alarm-badge.PROCÃ‰DÃ‰ { background: rgba(255,171,0,0.15); color: var(--amber); }
  .alarm-badge.INFO { background: rgba(0,200,255,0.1); color: var(--accent); }
  .alarm-msg { flex: 1; color: var(--text); }
  .alarm-ack-btn { font-size: 10px; font-family: var(--mono); background: none; border: 1px solid var(--border); color: var(--muted); padding: 2px 7px; cursor: pointer; border-radius: 2px; }
  .alarm-ack-btn:hover { border-color: var(--accent2); color: var(--accent); }

  /* TREND */
  .trend-wrap { height: 200px; }

  /* REGULATION */
  .reg-page { display: flex; flex-direction: column; gap: 12px; }
  .reg-top { display: grid; grid-template-columns: minmax(300px, 0.85fr) minmax(420px, 1.15fr); gap: 12px; }
  .reg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 10px; }
  .reg-field { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; }
  .reg-field label { display: block; font-family: var(--mono); font-size: 10px; color: var(--muted); letter-spacing: 1px; text-transform: uppercase; margin-bottom: 6px; }
  .reg-field input, .reg-field select { width: 100%; background: var(--bg0); border: 1px solid var(--border); color: var(--text); padding: 7px 9px; border-radius: 2px; font-family: var(--mono); }
  .reg-kpi { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; min-height: 74px; }
  .reg-kpi .label { font-family: var(--mono); font-size: 10px; color: var(--muted); letter-spacing: 1px; text-transform: uppercase; margin-bottom: 6px; }
  .reg-kpi .value { font-family: var(--mono); font-size: 20px; color: var(--accent); }
  .reg-kpi.best { border-color: rgba(0,230,118,0.45); background: rgba(0,230,118,0.06); }
  .reg-chart { height: 280px; }
  .reg-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  .pid-badge { font-family: var(--mono); font-size: 11px; color: var(--amber); border: 1px solid rgba(255,171,0,0.35); background: rgba(255,171,0,0.08); border-radius: 2px; padding: 2px 6px; }
  @media (max-width: 980px) {
    .reg-top { grid-template-columns: 1fr; }
  }

  /* MAINTENANCE */
  .maint-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
  .maint-item { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; }
  .maint-item-label { font-size: 11px; color: var(--muted); margin-bottom: 6px; letter-spacing: 0.5px; }
  .maint-item select, .maint-item input[type=range] { width: 100%; background: var(--bg0); border: 1px solid var(--border); color: var(--text); padding: 4px 8px; border-radius: 2px; font-family: var(--mono); }
  .maint-item input[type=number] { width: 80px; background: var(--bg0); border: 1px solid var(--border); color: var(--text); padding: 4px 8px; border-radius: 2px; font-family: var(--mono); }
  .simulation-page { display: flex; flex-direction: column; gap: 12px; }
  .simulation-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .simulation-actions.compact { align-items: stretch; }
  .simulation-actions.compact .btn-maint { flex: 1 1 100px; min-height: 30px; }
  .simulation-kpi { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; min-height: 74px; }
  .simulation-kpi-value { font-family: var(--mono); font-size: 18px; color: var(--text); }
  .simulation-kpi-value.ok { color: var(--green); }
  .simulation-kpi-value.warn { color: var(--amber); }
  .simulation-kpi-value.err { color: var(--red); }
  .simulation-slider { background: var(--bg0); border: 1px solid var(--border); border-radius: 3px; padding: 9px 10px; margin-bottom: 8px; }
  .simulation-slider input { width: 100%; accent-color: var(--accent); }
  .simulation-slider-head { display: flex; justify-content: space-between; gap: 10px; font-size: 11px; color: var(--muted); margin-bottom: 6px; }
  .simulation-slider-head strong { color: var(--accent); font-family: var(--mono); font-size: 12px; }
  .btn-maint { font-size: 11px; padding: 4px 10px; border: 1px solid var(--border); background: var(--bg0); color: var(--text); cursor: pointer; border-radius: 2px; font-family: var(--mono); margin-top: 4px; }
  .btn-maint:hover { border-color: var(--accent2); color: var(--accent); }
  .btn-maint:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-maint.danger { border-color: var(--red); color: var(--red); }
  .btn-maint.danger:hover { background: rgba(255,61,61,0.1); }

  /* TIA TABLE */
  .tia-table { width: 100%; border-collapse: collapse; font-size: 12px; font-family: var(--mono); }
  .tia-table th { background: var(--bg2); color: var(--accent); font-size: 11px; letter-spacing: 1px; padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--border); }
  .tia-table td { padding: 6px 10px; border-bottom: 1px solid var(--border); color: var(--text); }
  .tia-table tr:hover td { background: var(--bg2); }
  .tia-cat { font-size: 10px; padding: 2px 6px; border-radius: 2px; }
  .tia-cat.C1 { background: rgba(0,200,255,0.1); color: var(--accent); }
  .tia-cat.C2 { background: rgba(0,230,118,0.1); color: var(--green); }
  .tia-cat.CS { background: rgba(255,171,0,0.1); color: var(--amber); }
  .tia-cat.GEN { background: rgba(255,61,61,0.1); color: var(--red); }
  .tia-cat.OP { background: rgba(180,100,255,0.1); color: #b468ff; }

  /* PLCSIM */
  .plcsim-page { display: flex; flex-direction: column; gap: 12px; }
  .plcsim-top { display: grid; grid-template-columns: minmax(320px, 1.1fr) minmax(320px, 0.9fr); gap: 12px; }
  .plcsim-status { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
  .plcsim-status-item { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 10px; }
  .plcsim-label { font-family: var(--mono); font-size: 10px; color: var(--muted); letter-spacing: 1px; text-transform: uppercase; margin-bottom: 4px; }
  .plcsim-value { font-family: var(--mono); font-size: 16px; color: var(--text); }
  .plcsim-value.ok { color: var(--green); }
  .plcsim-value.err { color: var(--red); }
  .plcsim-converter { display: grid; grid-template-columns: repeat(3, minmax(110px, 1fr)); gap: 10px; }
  .plcsim-converter input { width: 100%; background: var(--bg0); border: 1px solid var(--border); color: var(--text); padding: 7px 9px; border-radius: 2px; font-family: var(--mono); }
  .plcsim-result { background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; padding: 9px; font-family: var(--mono); color: var(--amber); }
  .plcsim-filters { display: flex; gap: 6px; flex-wrap: wrap; }
  .plcsim-table-wrap { max-height: calc(100vh - 310px); min-height: 360px; overflow: auto; }
  .plcsim-table .raw { color: var(--amber); font-weight: 700; }
  .plcsim-table .real { color: var(--green); font-weight: 700; }
  .plcsim-table .scale { color: var(--muted); font-size: 11px; }
  @media (max-width: 900px) {
    .plcsim-top { grid-template-columns: 1fr; }
    .plcsim-converter { grid-template-columns: 1fr 1fr; }
  }

  /* BYPASS BADGE */
  .bypass-info { display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: var(--bg2); border: 1px solid var(--border); border-radius: 3px; font-size: 12px; }
  .bypass-pos { font-family: var(--mono); font-size: 13px; }
  .bypass-pos.pos1 { color: var(--amber); }
  .bypass-pos.pos2 { color: var(--green); }

  /* MISC */
  .section-title { font-family: var(--mono); font-size: 11px; color: var(--muted); letter-spacing: 2px; text-transform: uppercase; margin-bottom: 10px; }
  .row { display: flex; gap: 12px; }
  .col { flex: 1; }
  @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0.3} }
  .pipe-active { stroke-dasharray:12 6; animation:pipe-dash .6s linear infinite; }
  @keyframes pipe-dash { to { stroke-dashoffset:-18; } }
  .flowing { animation: flowpulse 1s ease-in-out infinite; }
  @keyframes flowpulse { 0%,100%{opacity:0.6} 50%{opacity:1} }
  .login-overlay { position:fixed;inset:0;background:rgba(0,0,0,0.8);z-index:999;display:flex;align-items:center;justify-content:center; }
  .login-box { background:var(--bg1);border:1px solid var(--border);padding:32px;border-radius:4px;width:320px; }
  .login-title { font-family:var(--mono);color:var(--accent);font-size:14px;letter-spacing:2px;margin-bottom:20px; }
  .login-input { width:100%;background:var(--bg0);border:1px solid var(--border);color:var(--text);padding:8px 12px;font-family:var(--mono);font-size:16px;border-radius:2px;margin-bottom:12px; }
  .login-input:focus { outline:none;border-color:var(--accent2); }
  .login-err { color:var(--red);font-size:12px;margin-bottom:8px;font-family:var(--mono); }
  .scrollable-table { max-height: 600px; overflow-y: auto; }
  ::-webkit-scrollbar { width:6px; height:6px; }
  ::-webkit-scrollbar-track { background:var(--bg0); }
  ::-webkit-scrollbar-thumb { background:var(--border); border-radius:3px; }
  ::-webkit-scrollbar-thumb:hover { background:var(--accent2); }
`;

// â”€â”€â”€ TANK CARD COMPONENT â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function TankCard({ tank, id }) {
  const pct = (tank.vol / tank.maxVol) * 100;
  const tempErr = (tank.temp - tank.setpoint).toFixed(1);
  const tempOk = Math.abs(tank.temp - tank.setpoint) <= 2;

  const levelColor = pct > 90 ? "#ffab00" : pct > 15 ? "#00e676" : "#ff3d3d";
  const stateColor = tank.fault ? "#ff3d3d" : tank.state === TANK_STATES.READY ? "#00e676" : tank.state === TANK_STATES.FAULT ? "#ff3d3d" : "#00c8ff";

  return (
    <div className={`tank-card${tank.fault ? " fault" : ""}`}>
      <div className="tank-name">{id} â€” {tank.maxVol}L</div>
      <div className="tank-state" style={{ color: stateColor }}>{tank.state}</div>
      <div className="tank-level-bar-wrap">
        <div className="tank-level-bar" style={{ width: `${pct}%`, background: levelColor }} />
      </div>
      <div className="tank-row"><span className="label">Volume</span><span className="value">{tank.vol.toFixed(0)} L ({pct.toFixed(1)}%)</span></div>
      <div className="tank-row"><span className="label">Limite op.</span><span className="value">{tank.opMaxVol} L</span></div>
      <div className="tank-row"><span className="label">TempÃ©rature</span><span className={`value ${tempOk ? "ok" : "hot"}`}>{tank.temp.toFixed(1)} Â°C</span></div>
      <div className="tank-row"><span className="label">Consigne</span><span className="value">{tank.setpoint} Â°C</span></div>
      <div className="tank-row"><span className="label">Erreur TÂ°</span><span className={`value ${tempOk ? "ok" : "err"}`}>{tempErr > 0 ? "+" : ""}{tempErr} Â°C</span></div>
      <div className="tank-row"><span className="label">Pression</span><span className="value">{tank.pressure.toFixed(2)} bar</span></div>
      <div className="tank-row"><span className="label">Vanne entrÃ©e</span><span className="value">{tank.valveIn}%</span></div>
      <div className="tank-row"><span className="label">Vanne sortie</span><span className="value">{tank.valveOut}%</span></div>
      <div className="tank-row"><span className="label">DÃ©bit entrant</span><span className="value">{tank.flowIn.toFixed(1)} L/min</span></div>
      <div className="tank-row"><span className="label">Vol. cumulÃ© in</span><span className="value">{tank.cumulIn.toFixed(0)} L</span></div>
      <div className="tank-row"><span className="label">Vol. cumulÃ© out</span><span className="value">{tank.cumulOut.toFixed(0)} L</span></div>
      <div className="indicator-row">
        <span className={`indicator ${tank.levelLow ? "on" : "err"}`}>NMIN{tank.levelLow ? "âœ“" : "âœ—"}</span>
        <span className={`indicator ${tank.levelHigh ? "warn" : "off"}`}>NMAX</span>
        <span className={`indicator ${tank.heaterOn ? "on" : "off"}`}>RES {tank.heaterOn ? tank.heaterPower + "%" : "OFF"}</span>
        <span className={`indicator ${tank.mixerOn ? "on" : "off"}`}>MIX</span>
        {tank.csRefill && <span className="indicator warn">â†º RECHG CS</span>}
        {tank.fault && <span className="indicator err">âš  {tank.faultMsg}</span>}
      </div>
    </div>
  );
}

function HmiLedPanel({ state, pendingConfirm, onConfirm, onCancel }) {
  const activeDemands = Object.values(state.demands).filter(isDemandActive);
  const validDemand = activeDemands.some((d) => d.temp >= TEMP_MIN && d.temp <= TEMP_MAX && d.vol > 0 && d.vol <= CS_OP_MAX);
  const confirmed = activeDemands.some((d) => d.confirmed);
  const csFill = csReceivingWater(state);
  const csSource = !!state.csCorrection?.active;
  const csC1Stop = state.tanks.CS.fault && state.tanks.C1.fault;
  const csToOp = activeDemands.some((d) =>
    d.assignedTo === "CS" &&
    d.state === DEMAND_STATES.DISTRIBUTING &&
    !d.waitReason?.includes("pause")
  );
  const c2Bypass = state.bypassPos === 2 && state.tanks.C2.valveOut > 0;
  const criticalFault = state.emergency || (state.alarmsEnabled && (!state.heartbeat.ok || state.alarms.some((a) => !a.acked && a.severity === "CRITIQUE")));

  const ledItems = [
    ["Alarmes ON", state.alarmsEnabled, state.alarmsEnabled ? "on" : "err"],
    ["Demande valide", validDemand, "on"],
    ["HMI requise", !!pendingConfirm, "warn"],
    ["HMI validÃ©e", confirmed, "on"],
    ["CS remplissage", csFill, "warn"],
    ["Source CS", csSource, "purple"],
    ["CS â†’ OP", csToOp, "purple"],
    ["ArrÃªt CS=C1", csC1Stop, "err"],
    ["Bypass C2", c2Bypass, "on"],
    ["Heartbeat", state.heartbeat.ok, state.heartbeat.ok ? "on" : "err"],
    ["DÃ©faut", criticalFault, "err"],
  ];

  return (
    <div className="hmi-panel">
      <div className="hmi-head">
        <span className="panel-title">Interface LED / HMI</span>
        <span className={`hmi-mode ${state.mode === SYSTEM_MODES.AUTO ? "auto" : "manual"}`}>{state.mode}</span>
      </div>
      <div className="hmi-led-grid">
        {ledItems.map(([label, active, tone]) => (
          <div key={label} className="hmi-led-row">
            <span className={`led-dot ${active ? tone : "off"}`} />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="hmi-actions">
        {pendingConfirm ? (
          <>
            <div className="hmi-message">
              Validation requise : {pendingConfirm.opKey} Â· {pendingConfirm.vol}L Ã  {pendingConfirm.temp}Â°C
            </div>
            <button className="btn-primary" onClick={onConfirm}>Valider HMI</button>
            <button className="btn-maint" onClick={onCancel}>Refuser</button>
          </>
        ) : (
          <div className="hmi-message">
            {activeDemands.length > 0 ? `${activeDemands.length} demande(s) active(s)` : "Attente demande opÃ©rateur"}
          </div>
        )}
      </div>
    </div>
  );
}

function PumpControlPanel({ state, onSetPump, onTogglePumpOverride }) {
  const openings = { ...PUMP_DEFAULTS, ...(state.pumpOpenings || {}) };
  openings.OP1 = state.flowSetOP1 ?? openings.OP1;
  openings.OP2 = state.flowSetOP2 ?? openings.OP2;
  const overrides = { ...makePumpOverrideMap(false), ...(state.manualPumpOverride || {}) };

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Commande ouverture pompes / vannes</span>
        <span className={`hmi-mode ${state.csCorrection?.active ? "manual" : "auto"}`}>
          Source CS {state.csCorrection?.active ? `${state.csCorrection.valve}%` : "OFF"}
        </span>
      </div>
      <div className="panel-body">
        <div className="pump-grid">
          {PUMP_CHANNELS.map((pump) => {
            const value = clampNumber(openings[pump.key] ?? 0, 0, 100);
            const actual = clampNumber(actuatorOutputForChannel(state, pump.key), 0, 100);
            const forced = !!overrides[pump.key];
            return (
              <div key={pump.key} className={`pump-control${forced ? " forced" : ""}`}>
                <div className="pump-control-head">
                  <span className="pump-name">{pump.label}</span>
                  <span className="pump-value">{value}%</span>
                </div>
                <div className="pump-real-row">
                  <span className={`led-dot ${actual > 0 ? (forced ? "warn" : "on") : "off"}`} />
                  <span>Sortie rÃ©elle {actual}%</span>
                  <span className={`pump-mode ${forced ? "forced" : "auto"}`}>{forced ? "ON manuel" : "AUTO"}</span>
                </div>
                <div className="pump-actions">
                  <button className="pump-btn" onClick={() => onSetPump(pump.key, value - 5)}>-</button>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={value}
                    onChange={(e) => onSetPump(pump.key, parseInt(e.target.value))}
                  />
                  <button className="pump-btn" onClick={() => onSetPump(pump.key, value + 5)}>+</button>
                </div>
                <div className="pump-command-row">
                  <button className={`btn-maint${forced ? " btn-primary" : ""}`} onClick={() => onTogglePumpOverride(pump.key, true)}>
                    Ouvrir
                  </button>
                  <button className="btn-maint" onClick={() => onSetPump(pump.key, 0)}>
                    0%
                  </button>
                  <button className="btn-maint danger" onClick={() => onTogglePumpOverride(pump.key, false)}>
                    Fermer
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AlarmLedMatrix({ state }) {
  const groups = getAlarmLedGroups(state);
  const isItemActive = (item) => item.active && (state.alarmsEnabled || item.key === "emergency");
  const activeCount = groups.flatMap((g) => g.items).filter(isItemActive).length;

  return (
    <div className="alarm-led-panel">
      <div className="hmi-head">
        <span className="panel-title">LED alarmes systÃ¨me</span>
        <span className={`hmi-mode ${activeCount > 0 ? "manual" : "auto"}`}>
          {state.alarmsEnabled ? `${activeCount} active(s)` : "Alarmes OFF"}
        </span>
      </div>
      <div className="alarm-led-groups">
        {groups.map((group) => (
          <div key={group.title} className="alarm-led-group">
            <div className="alarm-led-title">{group.title}</div>
            <div className="alarm-led-grid">
              {group.items.map((item) => (
                <div key={item.key} className="hmi-led-row">
                  <span className={`led-dot ${isItemActive(item) ? (item.severity === "critical" ? "err" : "warn") : "off"}`} />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OperatorHmiPanel({ state, onSetAvailability, onStartWork, onReset }) {
  return (
    <div className="operator-hmi-grid">
      {["OP1", "OP2"].map((opKey) => {
        const op = state.operators[opKey];
        const d = state.demands[opKey];
        const activeDemand = isDemandActive(d);
        const canWork = op.state === OPERATOR_STATES.RECEIVED || op.state === OPERATOR_STATES.DONE;
        const canReset = !activeDemand && op.state !== OPERATOR_STATES.WORKING;
        const statusTone =
          op.state === OPERATOR_STATES.UNAVAILABLE ? "err" :
          op.state === OPERATOR_STATES.WORKING ? "warn" :
          op.available ? "on" : "purple";

        return (
          <div key={opKey} className="operator-card">
            <div className="operator-head">
              <div>
                <div className="op-title">{opKey} â€” Poste opÃ©rateur</div>
                <div className="operator-state">
                  <span className={`led-dot ${statusTone}`} />
                  <span>{op.state}</span>
                </div>
              </div>
              <span className={`indicator ${op.available ? "on" : "off"}`}>
                {op.available ? "DISPO" : "OCCUPÃ‰"}
              </span>
            </div>

            <div className="operator-metrics">
              <div className="tank-row"><span className="label">Demande active</span><span className="value">{activeDemand ? `#${d.seq} ${d.vol}L @ ${d.temp}Â°C` : "â€”"}</span></div>
              <div className="tank-row"><span className="label">DerniÃ¨re rÃ©ception</span><span className="value">{op.lastVol > 0 ? `${op.lastVol}L @ ${op.lastTemp.toFixed(1)}Â°C` : "â€”"}</span></div>
              <div className="tank-row"><span className="label">Lots terminÃ©s</span><span className="value">{op.batchesDone}</span></div>
            </div>

            <div className="operator-progress">
              <div style={{ width: `${op.workProgress}%` }} />
            </div>
            <div className="operator-actions">
              <button className="btn-maint" onClick={() => onSetAvailability(opKey, true)} disabled={activeDemand || op.state === OPERATOR_STATES.WORKING}>Poste prÃªt</button>
              <button className="btn-maint danger" onClick={() => onSetAvailability(opKey, false)} disabled={activeDemand || op.state === OPERATOR_STATES.WORKING}>Indispo</button>
              <button className="btn-primary" onClick={() => onStartWork(opKey)} disabled={!canWork}>DÃ©marrer travail</button>
              <button className="btn-maint" onClick={() => onReset(opKey)} disabled={!canReset}>Reset poste</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function HmiPortal({
  role,
  state,
  onSubmitDemandValues,
  onSendMaintenanceRequest,
  onReplyTicket,
  onSetAvailability,
}) {
  const [opKey, setOpKey] = useState("OP1");
  const [vol, setVol] = useState("120");
  const [temp, setTemp] = useState("75");
  const [message, setMessage] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const activeTickets = (state.hmiTickets || []).filter((t) => t.status !== "CLOS");
  const operatorTickets = activeTickets.filter((t) => t.from === opKey);
  const pendingTickets = activeTickets.filter((t) => t.status === "ENVOYÃ‰");
  const canUseOperator = role === USER_ROLES.OPERATOR || role === USER_ROLES.ADMIN;
  const canUseMaintenance = role === USER_ROLES.MAINTENANCE || role === USER_ROLES.ADMIN;
  const d = state.demands[opKey];
  const op = state.operators[opKey];

  const sendMessage = () => {
    if (!message.trim()) return;
    onSendMaintenanceRequest(opKey, message.trim());
    setMessage("");
  };

  return (
    <div className="hmi-role-page">
      {canUseOperator && (
        <div className="panel hmi-window">
          <div className="panel-header">
            <span className="panel-title">FenÃªtre HMI opÃ©rateur</span>
            <span className={`hmi-mode ${state.opcua?.connected ? "auto" : "manual"}`}>
              OPC UA {state.opcua?.connected ? "LIÃ‰" : "NON LIÃ‰"}
            </span>
          </div>
          <div className="panel-body">
            <div className="hmi-role-tools">
              {["OP1", "OP2"].map((id) => (
                <button key={id} className={`btn-maint${opKey === id ? " btn-primary" : ""}`} onClick={() => setOpKey(id)}>
                  {id}
                </button>
              ))}
              <span className={`indicator ${op.available ? "on" : "off"}`}>
                {op.available ? "POSTE DISPONIBLE" : "POSTE OCCUPÃ‰"}
              </span>
              <button className="btn-maint" onClick={() => onSetAvailability(opKey, true)}>Poste prÃªt</button>
              <button className="btn-maint danger" onClick={() => onSetAvailability(opKey, false)} disabled={isDemandActive(d)}>Indispo</button>
            </div>

            <div className="hmi-status-grid">
              <div className="hmi-status-card">
                <div className="plcsim-label">Demande {opKey}</div>
                <div className="plcsim-value">{d.state}</div>
                <div className="hmi-small">{d.vol > 0 ? `${d.vol}L Ã  ${d.temp}Â°C Â· ${d.volDelivered.toFixed(1)}L fournis` : "Aucune demande active"}</div>
                {d.waitReason && <div className="hmi-warn">{d.waitReason}</div>}
              </div>
              <div className="hmi-status-card">
                <div className="plcsim-label">Cuve stockage CS</div>
                <div className="plcsim-value">{state.tanks.CS.vol.toFixed(0)}L Â· {state.tanks.CS.temp.toFixed(1)}Â°C</div>
                <div className="hmi-small">Route active : {d.route ? (d.route === "OP" ? "C2 bypass OP" : "CS") : "â€”"}</div>
              </div>
              <div className="hmi-status-card">
                <div className="plcsim-label">Bypass C2</div>
                <div className={`plcsim-value ${state.bypassPos === 2 ? "ok" : ""}`}>{state.bypassPos === 2 ? "VERS OP" : "VERS CS"}</div>
                <div className="hmi-small">C2 sortie {state.tanks.C2.valveOut}% Â· OP1 {state.valveOP1}% Â· OP2 {state.valveOP2}%</div>
              </div>
            </div>

            <div className="hmi-form-grid">
              <label>
                <div className="plcsim-label">Volume demandÃ©</div>
                <input className="form-input" type="number" min="1" max={CS_OP_MAX} value={vol} onChange={(e) => setVol(e.target.value)} />
              </label>
              <label>
                <div className="plcsim-label">TempÃ©rature</div>
                <input className="form-input" type="number" min={TEMP_MIN} max={TEMP_MAX} value={temp} onChange={(e) => setTemp(e.target.value)} />
              </label>
              <button className="btn-primary" onClick={() => onSubmitDemandValues(opKey, vol, temp)} disabled={!state.running || state.mode !== SYSTEM_MODES.AUTO || !operatorCanReceive(state, opKey) || isDemandActive(d)}>
                Envoyer demande cuve
              </button>
            </div>

            <div className="hmi-message-box">
              <div className="plcsim-label">Message au maintenancier</div>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ex: besoin validation, anomalie poste, attente rÃ©ponse..." />
              <button className="btn-maint" onClick={sendMessage}>Envoyer au maintenancier</button>
            </div>

            <div className="hmi-ticket-list">
              <div className="plcsim-label">RÃ©ponses maintenance</div>
              {operatorTickets.length === 0 && <div className="hmi-small">Aucune demande HMI envoyÃ©e.</div>}
              {operatorTickets.slice(0, 5).map((ticket) => (
                <div key={ticket.id} className={`hmi-ticket ${ticket.status === "RÃ‰PONDU" ? "answered" : ""}`}>
                  <div><strong>#{ticket.id}</strong> {ticket.text}</div>
                  <div className="hmi-small">Statut : {ticket.status} Â· {ticket.time}</div>
                  {ticket.response && <div className="hmi-response">RÃ©ponse : {ticket.response}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {canUseMaintenance && (
        <div className="panel hmi-window">
          <div className="panel-header">
            <span className="panel-title">HMI maintenance â€” demandes opÃ©rateur reÃ§ues</span>
            <span className={`hmi-mode ${pendingTickets.length > 0 ? "manual" : "auto"}`}>
              {pendingTickets.length} Ã  traiter
            </span>
          </div>
          <div className="panel-body">
            <div className="hmi-status-grid">
              {["OP1", "OP2"].map((id) => {
                const demand = state.demands[id];
                return (
                  <div key={id} className="hmi-status-card">
                    <div className="plcsim-label">{id} demande procÃ©dÃ©</div>
                    <div className="plcsim-value">{demand.state}</div>
                    <div className="hmi-small">{demand.vol > 0 ? `${demand.vol}L Ã  ${demand.temp}Â°C Â· source ${demand.assignedTo || "â€”"}` : "Aucune"}</div>
                    {demand.waitReason && <div className="hmi-warn">{demand.waitReason}</div>}
                  </div>
                );
              })}
            </div>

            <div className="hmi-ticket-list">
              {activeTickets.length === 0 && <div className="hmi-small">Aucune demande opÃ©rateur reÃ§ue.</div>}
              {activeTickets.map((ticket) => (
                <div key={ticket.id} className={`hmi-ticket ${ticket.status === "RÃ‰PONDU" ? "answered" : ""}`}>
                  <div className="hmi-ticket-head">
                    <strong>#{ticket.id} Â· {ticket.from}</strong>
                    <span className={`indicator ${ticket.status === "RÃ‰PONDU" ? "on" : "warn"}`}>{ticket.status}</span>
                  </div>
                  <div>{ticket.text}</div>
                  <div className="hmi-small">ReÃ§u : {ticket.time}</div>
                  {ticket.response && <div className="hmi-response">RÃ©ponse envoyÃ©e : {ticket.response}</div>}
                  {ticket.status !== "RÃ‰PONDU" && (
                    <div className="hmi-reply-row">
                      <input
                        className="form-input hmi-reply-input"
                        value={replyDrafts[ticket.id] || ""}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))}
                        placeholder="RÃ©ponse maintenance"
                      />
                      <button className="btn-primary" onClick={() => onReplyTicket(ticket.id, replyDrafts[ticket.id] || "Demande acceptÃ©e, intervention en cours")}>
                        Envoyer rÃ©ponse
                      </button>
                      <button className="btn-maint" onClick={() => onReplyTicket(ticket.id, "Demande refusÃ©e : conditions non disponibles")}>
                        Refuser
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// â”€â”€â”€ SYNOPTIC SVG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Topology (faithful to P&ID Fig 2.5):
//   EAU PURIFIÃ‰E â†’ V-EC1 â†’ C1 â†’ V-SC1 â†’ COLLECTEUR COMMUN 1 â†’ V-ICS â†’ CS â†’ V-SCS â†’ FIT â†’ OP1
//                                                                                           â†’ OP2
//   EAU PURIFIÃ‰E â†’ V-EC2 â†’ C2 â†’ V-SC2 â†’ V-BYP (Pos A) â†’ COLLECTEUR COMMUN 1
//                                         V-BYP (Pos B) â†’ direct â†’ OP1
//                                                                  â†’ OP2
function RegulationOptimizerPanel({ state, onApplyPid }) {
  const [tankId, setTankId] = useState("C1");
  const tank = state.tanks[tankId];
  const currentGains = state.pidGains?.[tankId] || DEFAULT_PID_GAINS;
  const [startTemp, setStartTemp] = useState("20");
  const [targetTemp, setTargetTemp] = useState("80");
  const [volume, setVolume] = useState("300");
  const [manualKp, setManualKp] = useState("4.8");
  const [manualKi, setManualKi] = useState("0.12");
  const [manualKd, setManualKd] = useState("1.0");

  const scenario = {
    startTemp: numOr(startTemp, tank.temp),
    targetTemp: clampNumber(numOr(targetTemp, tank.setpoint), TEMP_MIN, TEMP_MAX),
    volume: clampNumber(numOr(volume, tank.opMaxVol), 20, tank.opMaxVol),
  };

  const candidates = [
    { key: "current", label: `Actuel ${tankId}`, ...currentGains },
    { key: "manual", label: "Manuel", kp: numOr(manualKp, 0), ki: numOr(manualKi, 0), kd: numOr(manualKd, 0) },
    ...PID_PROFILE_LIBRARY,
  ].map((candidate) => {
    const result = simulateRegulationResponse({ ...scenario, ...candidate });
    return { ...candidate, ...result.metrics, points: result.points };
  });

  const best = [...candidates].sort((a, b) => a.score - b.score)[0];
  const chartRows = candidates[0].points.map((point, index) => {
    const row = { t: point.t, Consigne: scenario.targetTemp };
    candidates.forEach((candidate) => {
      row[candidate.label] = candidate.points[index]?.temp ?? null;
    });
    return row;
  });
  const bestIsManual = best.key === "manual";

  return (
    <div className="reg-page">
      <div className="reg-top">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Optimisation PID thermique</span>
            <span className="pid-badge">{tankId} Â· {currentGains.label}</span>
          </div>
          <div className="panel-body">
            <div className="reg-grid">
              <div className="reg-field">
                <label>Cuve</label>
                <select value={tankId} onChange={(e) => {
                  const nextTank = state.tanks[e.target.value];
                  setTankId(e.target.value);
                  setStartTemp(nextTank.temp.toFixed(1));
                  setTargetTemp(nextTank.setpoint.toString());
                  setVolume(Math.min(nextTank.opMaxVol, Math.max(20, nextTank.vol || nextTank.opMaxVol)).toFixed(0));
                }}>
                  {["C1", "C2", "CS"].map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
              </div>
              <div className="reg-field">
                <label>Temp. dÃ©part</label>
                <input type="number" min="0" max="99" step="0.5" value={startTemp} onChange={(e) => setStartTemp(e.target.value)} />
              </div>
              <div className="reg-field">
                <label>Consigne</label>
                <input type="number" min={TEMP_MIN} max={TEMP_MAX} step="0.5" value={targetTemp} onChange={(e) => setTargetTemp(e.target.value)} />
              </div>
              <div className="reg-field">
                <label>Volume</label>
                <input type="number" min="20" max={tank.opMaxVol} step="10" value={volume} onChange={(e) => setVolume(e.target.value)} />
              </div>
            </div>

            <div className="reg-grid" style={{ marginTop: "10px" }}>
              <div className="reg-field">
                <label>Kp manuel</label>
                <input type="number" min="0" max="12" step="0.1" value={manualKp} onChange={(e) => setManualKp(e.target.value)} />
              </div>
              <div className="reg-field">
                <label>Ki manuel</label>
                <input type="number" min="0" max="1" step="0.01" value={manualKi} onChange={(e) => setManualKi(e.target.value)} />
              </div>
              <div className="reg-field">
                <label>Kd manuel</label>
                <input type="number" min="0" max="5" step="0.1" value={manualKd} onChange={(e) => setManualKd(e.target.value)} />
              </div>
            </div>

            <div className="reg-actions">
              <button className="btn-primary" onClick={() => onApplyPid(tankId, best, best.label, scenario.targetTemp)}>
                Appliquer meilleur PID
              </button>
              <button className="btn-maint" onClick={() => onApplyPid(tankId, candidates.find((c) => c.key === "manual"), "Manuel", scenario.targetTemp)}>
                Appliquer manuel
              </button>
              <button className="btn-maint" onClick={() => {
                setStartTemp(tank.temp.toFixed(1));
                setTargetTemp(tank.setpoint.toString());
                setVolume(Math.min(tank.opMaxVol, Math.max(20, tank.vol || tank.opMaxVol)).toFixed(0));
              }}>
                Lire cuve live
              </button>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">RÃ©sultat optimisation</span>
            <span className={`hmi-mode ${bestIsManual ? "manual" : "auto"}`}>{best.label}</span>
          </div>
          <div className="panel-body">
            <div className="reg-grid">
              <div className="reg-kpi best">
                <div className="label">Kp / Ki / Kd</div>
                <div className="value">{best.kp.toFixed(2)} Â· {best.ki.toFixed(2)} Â· {best.kd.toFixed(2)}</div>
              </div>
              <div className="reg-kpi">
                <div className="label">DÃ©passement</div>
                <div className="value">{best.overshoot.toFixed(2)}Â°C</div>
              </div>
              <div className="reg-kpi">
                <div className="label">Stabilisation</div>
                <div className="value">{best.settlingTime.toFixed(0)}s</div>
              </div>
              <div className="reg-kpi">
                <div className="label">Ã‰nergie</div>
                <div className="value">{best.energy.toFixed(1)}%</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Courbe de rÃ©ponse simulÃ©e</span></div>
        <div className="panel-body">
          <div className="reg-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f3050" />
                <XAxis dataKey="t" stroke="#4a6080" tick={{ fontSize: 10 }} />
                <YAxis stroke="#4a6080" tick={{ fontSize: 10 }} domain={[Math.max(0, scenario.startTemp - 5), Math.min(105, scenario.targetTemp + 15)]} />
                <Tooltip contentStyle={{ background: "#0f1520", border: "1px solid #1f3050", color: "#c8d8e8", fontSize: "11px" }} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="Consigne" stroke="#ffab00" strokeDasharray="5 5" dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey={`Actuel ${tankId}`} stroke="#00c8ff" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line type="monotone" dataKey="Manuel" stroke="#b468ff" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line type="monotone" dataKey="OptimisÃ©" stroke="#00e676" dot={false} strokeWidth={2} isAnimationActive={false} />
                <Line type="monotone" dataKey="Rapide" stroke="#ff6b6b" dot={false} strokeWidth={1.5} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Comparaison des rÃ©glages</span></div>
        <div className="panel-body" style={{ padding: 0 }}>
          <div className="scrollable-table">
            <table className="tia-table">
              <thead>
                <tr>
                  <th>Profil</th>
                  <th>Kp</th>
                  <th>Ki</th>
                  <th>Kd</th>
                  <th>DÃ©passement</th>
                  <th>Stabilisation</th>
                  <th>Ã‰nergie</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {[...candidates].sort((a, b) => a.score - b.score).map((row) => (
                  <tr key={row.key}>
                    <td style={{ color: row.key === best.key ? "var(--green)" : "var(--accent)", fontWeight: 700 }}>{row.label}</td>
                    <td>{row.kp.toFixed(2)}</td>
                    <td>{row.ki.toFixed(2)}</td>
                    <td>{row.kd.toFixed(2)}</td>
                    <td>{row.overshoot.toFixed(2)}Â°C</td>
                    <td>{row.settlingTime.toFixed(0)}s</td>
                    <td>{row.energy.toFixed(1)}</td>
                    <td>{row.score.toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function Synoptic({ state }) {
  const { tanks, bypassPos, valveOP1, valveOP2, demands, flowSetOP1, flowSetOP2 } = state;
  const C1 = tanks.C1, C2 = tanks.C2, CS = tanks.CS;

  const pctC1 = C1.vol / C1_MAX;
  const pctC2 = C2.vol / C2_MAX;
  const pctCS = CS.vol / CS_MAX;

  // Flow activity flags
  const flowC1in  = C1.valveIn  > 0;
  const flowC2in  = C2.valveIn  > 0;
  const flowC1out = C1.valveOut > 0;   // C1 â†’ collecteur
  const flowC2out = C2.valveOut > 0;   // C2 â†’ VBP
  const flowByp   = flowC2out;
  const flowPosA  = flowByp && bypassPos === 1; // VBP â†’ collecteur
  const flowPosB  = flowByp && bypassPos === 2; // VBP â†’ direct OP
  const flowColl  = flowC1out || flowPosA;      // collecteur active
  const flowCssource = !!state.csCorrection?.active;
  const flowCSin  = CS.valveIn  > 0 && !flowCssource;
  const csDemandActive = Object.values(demands).some((d) =>
    d.assignedTo === "CS" &&
    d.state === DEMAND_STATES.DISTRIBUTING &&
    !d.waitReason?.includes("pause")
  );
  const flowCSout = CS.valveOut > 0 || csDemandActive;
  const flowOP1   = valveOP1 > 0;
  const flowOP2   = valveOP2 > 0;

  const p = (active) => active ? "pipe-active" : "";
  const col = (active, hex) => active ? hex : "#1f3050";
  const HOT  = "#ff8c00";   // hot water (orange like P&ID)
  const COLD = "#00c8ff";   // cold/purified water (blue)
  const DIST = "#b468ff";   // distribution to operators (purple like P&ID)

  const tankColor = (t, fault) => fault ? "#ff3d3d" : t > 0.8 ? "#ffab00" : t > 0.1 ? "#00aadd" : "#1c2640";

  // â”€â”€ Layout key points â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // C1 tank:  x=80..185,   y=80..190
  // C2 tank:  x=235..340,  y=80..190
  // CS tank:  x=590..720,  y=80..230
  // Collecteur commun: cx=420, cy=310  (ellipse)
  // V-BYP:   x=420, y=220
  // V-ICS:   x=590, y=240  (CS inlet)
  // V-SCS:   x=720, cy=310 (CS outlet down)
  // Flowmeter FIT: x=790, y=310
  // OP split: x=860, y=270 (OP1) and y=350 (OP2)

  return (
    <svg viewBox="0 0 1020 480" className="synoptic-svg" style={{ background: "#0a0e14" }}>
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#0f1520" strokeWidth="0.5"/>
        </pattern>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <rect width="1020" height="480" fill="url(#grid)"/>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          COLD WATER INLETS  (top, blue arrows down)
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {/* V-EC1 inlet */}
      <text x="115" y="18" textAnchor="middle" fontSize="8" fill="#4a6080" fontFamily="Share Tech Mono">EAU PURIFIÃ‰E</text>
      <line x1="115" y1="22" x2="115" y2="55" stroke={col(flowC1in,COLD)} strokeWidth="2.5" className={p(flowC1in)}/>
      {/* V-EC1 valve symbol (gate) */}
      <polygon points="108,55 122,55 115,66" fill={col(flowC1in,COLD)} opacity="0.8"/>
      <text x="127" y="64" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-EC1</text>

      {/* V-EC2 inlet */}
      <text x="275" y="18" textAnchor="middle" fontSize="8" fill="#4a6080" fontFamily="Share Tech Mono">EAU PURIFIÃ‰E</text>
      <line x1="275" y1="22" x2="275" y2="55" stroke={col(flowC2in,COLD)} strokeWidth="2.5" className={p(flowC2in)}/>
      <polygon points="268,55 282,55 275,66" fill={col(flowC2in,COLD)} opacity="0.8"/>
      <text x="287" y="64" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-EC2</text>

      {/* Source purifiÃ©e vers CS : correction thermique si CS > demande opÃ©rateur */}
      <text x="890" y="18" textAnchor="middle" fontSize="8" fill="#4a6080" fontFamily="Share Tech Mono">SOURCE PURIFIÃ‰E CS</text>
      <text x="890" y="28" textAnchor="middle" fontSize="7" fill={flowCssource ? COLD : "#4a6080"} fontFamily="Share Tech Mono">
        {flowCssource ? `Correction ${state.csCorrection.valve}%` : "Correction TÂ°"}
      </text>
      <line x1="890" y1="32" x2="890" y2="55" stroke={col(flowCssource,COLD)} strokeWidth="2" className={p(flowCssource)}/>
      <polygon points="883,55 897,55 890,66" fill={col(flowCssource,COLD)} opacity="0.8"/>
      <text x="900" y="64" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">P-CS-SRC</text>
      <line x1="890" y1="66" x2="720" y2="66" stroke={col(flowCssource,COLD)} strokeWidth="2" className={p(flowCssource)}/>
      <line x1="720" y1="66" x2="720" y2="80" stroke={col(flowCssource,COLD)} strokeWidth="2" className={p(flowCssource)}/>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          C1 TANK   (left)
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="68" y="68" width="110" height="120" fill="#0f1520" stroke={C1.fault?"#ff3d3d":"#1f3050"} strokeWidth="1.5" rx="3"/>
      <rect x="68" y={68+120*(1-pctC1)} width="110" height={120*pctC1} fill={tankColor(pctC1,C1.fault)} opacity="0.7" rx="2"/>
      {/* Mixer */}
      {C1.mixerOn && <ellipse cx="123" cy="108" rx="18" ry="7" fill="none" stroke="#00e676" strokeWidth="1.5" className="pipe-active"/>}
      {C1.mixerOn && <line x1="123" y1="100" x2="123" y2="116" stroke="#00e676" strokeWidth="1.5"/>}
      {/* Heater */}
      <path d="M80,170 Q88,163 96,170 Q104,177 112,170 Q120,163 128,170" fill="none" stroke={C1.heaterOn?"#ffab00":"#2a3a50"} strokeWidth="2"/>
      {/* Labels */}
      <text x="123" y="93" textAnchor="middle" fontSize="11" fontFamily="Share Tech Mono" fill="#00c8ff" filter="url(#glow)">C1</text>
      <text x="123" y="136" textAnchor="middle" fontSize="8" fill="#c8d8e8">PrÃ©paration 300L</text>
      <text x="123" y="148" textAnchor="middle" fontSize="8" fill="#c8d8e8">{C1.vol.toFixed(0)}L Â· {C1.temp.toFixed(1)}Â°C</text>
      <text x="123" y="159" textAnchor="middle" fontSize="7" fill={C1.state==="PrÃªt"?"#00e676":C1.fault?"#ff3d3d":"#4a6080"}>{C1.state}</text>
      {/* HL sensor */}
      <line x1="178" y1="80" x2="195" y2="80" stroke="#4a6080" strokeWidth="1"/>
      <text x="197" y="83" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">HL-C1</text>
      {/* LL sensor */}
      <line x1="178" y1="168" x2="195" y2="168" stroke="#4a6080" strokeWidth="1"/>
      <text x="197" y="171" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">LL-C1</text>
      {/* PT100 */}
      <circle cx="55" cy="120" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="55" y="123" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PT</text>
      <line x1="64" y1="120" x2="68" y2="120" stroke="#1f3050" strokeWidth="1"/>
      {/* PI pressure */}
      <circle cx="55" cy="100" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="55" y="103" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PI</text>
      <line x1="64" y1="100" x2="68" y2="100" stroke="#1f3050" strokeWidth="1"/>
      {C1.fault && <text x="123" y="75" textAnchor="middle" fontSize="9" fill="#ff3d3d" fontFamily="Share Tech Mono">âš  {C1.faultMsg}</text>}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          C2 TANK   (centre-left)
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="225" y="68" width="110" height="120" fill="#0f1520" stroke={C2.fault?"#ff3d3d":"#1f3050"} strokeWidth="1.5" rx="3"/>
      <rect x="225" y={68+120*(1-pctC2)} width="110" height={120*pctC2} fill={tankColor(pctC2,C2.fault)} opacity="0.7" rx="2"/>
      {C2.mixerOn && <ellipse cx="280" cy="108" rx="18" ry="7" fill="none" stroke="#00e676" strokeWidth="1.5" className="pipe-active"/>}
      {C2.mixerOn && <line x1="280" y1="100" x2="280" y2="116" stroke="#00e676" strokeWidth="1.5"/>}
      <path d="M237,170 Q245,163 253,170 Q261,177 269,170 Q277,163 285,170 Q293,177 301,170 Q309,163 317,170 Q323,163 327,170" fill="none" stroke={C2.heaterOn?"#ffab00":"#2a3a50"} strokeWidth="2"/>
      <text x="280" y="93" textAnchor="middle" fontSize="11" fontFamily="Share Tech Mono" fill="#00c8ff" filter="url(#glow)">C2</text>
      <text x="280" y="136" textAnchor="middle" fontSize="8" fill="#c8d8e8">PrÃ©paration 300L</text>
      <text x="280" y="148" textAnchor="middle" fontSize="8" fill="#c8d8e8">{C2.vol.toFixed(0)}L Â· {C2.temp.toFixed(1)}Â°C</text>
      <text x="280" y="159" textAnchor="middle" fontSize="7" fill={C2.state==="PrÃªt"?"#00e676":C2.fault?"#ff3d3d":"#4a6080"}>{C2.state}</text>
      <line x1="335" y1="80" x2="350" y2="80" stroke="#4a6080" strokeWidth="1"/>
      <text x="352" y="83" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">HL-C2</text>
      <line x1="335" y1="168" x2="350" y2="168" stroke="#4a6080" strokeWidth="1"/>
      <text x="352" y="171" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">LL-C2</text>
      <circle cx="215" cy="120" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="215" y="123" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PT</text>
      <line x1="224" y1="120" x2="225" y2="120" stroke="#1f3050" strokeWidth="1"/>
      <circle cx="215" cy="100" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="215" y="103" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PI</text>
      {C2.fault && <text x="280" y="75" textAnchor="middle" fontSize="9" fill="#ff3d3d" fontFamily="Share Tech Mono">âš  {C2.faultMsg}</text>}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          CS TANK  (right, taller â€” 1200L)
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="590" y="68" width="130" height="170" fill="#0f1520" stroke={CS.fault?"#ff3d3d":"#1f3050"} strokeWidth="1.5" rx="3"/>
      <rect x="590" y={68+170*(1-pctCS)} width="130" height={170*pctCS} fill={tankColor(pctCS,CS.fault)} opacity="0.65" rx="2"/>
      {CS.mixerOn && <ellipse cx="655" cy="130" rx="22" ry="8" fill="none" stroke="#00e676" strokeWidth="1.5" className="pipe-active"/>}
      {CS.mixerOn && <line x1="655" y1="120" x2="655" y2="140" stroke="#00e676" strokeWidth="1.5"/>}
      <path d="M602,220 Q613,211 624,220 Q635,229 646,220 Q657,211 668,220 Q679,229 690,220 Q701,211 710,220" fill="none" stroke={CS.heaterOn?"#ffab00":"#2a3a50"} strokeWidth="2"/>
      <text x="655" y="100" textAnchor="middle" fontSize="12" fontFamily="Share Tech Mono" fill="#00c8ff" filter="url(#glow)">CS</text>
      <text x="655" y="155" textAnchor="middle" fontSize="8" fill="#c8d8e8">Stockage 1000L</text>
      <text x="655" y="167" textAnchor="middle" fontSize="8" fill="#c8d8e8">{CS.vol.toFixed(0)}L Â· {CS.temp.toFixed(1)}Â°C</text>
      <text x="655" y="178" textAnchor="middle" fontSize="8" fill={CS.vol/CS_MAX>0.6?"#00e676":"#ffab00"}>{((CS.vol/CS_MAX)*100).toFixed(0)}%</text>
      <text x="655" y="189" textAnchor="middle" fontSize="7" fill="#4a6080">{CS.state}</text>
      <line x1="720" y1="80"  x2="740" y2="80"  stroke="#4a6080" strokeWidth="1"/>
      <text x="742" y="83"  fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">HL-CS</text>
      <line x1="720" y1="226" x2="740" y2="226" stroke="#4a6080" strokeWidth="1"/>
      <text x="742" y="229" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">LL-CS</text>
      <circle cx="578" cy="150" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="578" y="153" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PT</text>
      <line x1="587" y1="150" x2="590" y2="150" stroke="#1f3050" strokeWidth="1"/>
      <circle cx="578" cy="130" r="9" fill="#0f1520" stroke="#1f3050" strokeWidth="1"/>
      <text x="578" y="133" textAnchor="middle" fontSize="6" fill="#4a6080" fontFamily="Share Tech Mono">PI</text>
      {CS.fault && <text x="655" y="78" textAnchor="middle" fontSize="9" fill="#ff3d3d" fontFamily="Share Tech Mono">âš  {CS.faultMsg}</text>}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          C1 OUTLET â†’ V-SC1 â†’ COLLECTEUR
          Hot water: orange
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <line x1="123" y1="188" x2="123" y2="285" stroke={col(flowC1out,HOT)} strokeWidth="2.5" className={p(flowC1out)}/>
      {/* V-SC1 valve at y=285 */}
      <polygon points="116,285 130,285 123,297" fill="#0f1520" stroke={col(flowC1out,HOT)} strokeWidth="1.5"/>
      <polygon points="116,297 130,297 123,285" fill="#0f1520" stroke={col(flowC1out,HOT)} strokeWidth="1.5"/>
      <text x="134" y="294" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-SC1</text>
      {/* Continue down to collecteur y=320, then right to ellipse left edge x=375 */}
      <line x1="123" y1="297" x2="123" y2="320" stroke={col(flowC1out,HOT)} strokeWidth="2.5" className={p(flowC1out)}/>
      <line x1="123" y1="320" x2="375" y2="320" stroke={col(flowC1out,HOT)} strokeWidth="2.5" className={p(flowC1out)}/>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          C2 OUTLET â†’ V-SC2 â†’ V-BYP
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <line x1="280" y1="188" x2="280" y2="258" stroke={col(flowC2out,HOT)} strokeWidth="2.5" className={p(flowC2out)}/>
      {/* V-SC2 valve at y=258 */}
      <polygon points="273,258 287,258 280,270" fill="#0f1520" stroke={col(flowC2out,HOT)} strokeWidth="1.5"/>
      <polygon points="273,270 287,270 280,258" fill="#0f1520" stroke={col(flowC2out,HOT)} strokeWidth="1.5"/>
      <text x="291" y="267" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-SC2</text>
      {/* C2 â†’ right to VBP left point x=408 at y=270 */}
      <line x1="280" y1="270" x2="408" y2="270" stroke={col(flowC2out,HOT)} strokeWidth="2.5" className={p(flowC2out)}/>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          V-BYP  â€”  2-position butterfly valve
          Pos A (1) = up â†’ collecteur commun 1
          Pos B (2) = right â†’ direct OP distribution
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {/* Valve body â€” diamond/butterfly */}
      <polygon
        points="420,258 432,270 420,282 408,270"
        fill="#0f1520"
        stroke={bypassPos===2 ? HOT : HOT}
        strokeWidth="2"
      />
      <text x="420" y="273" textAnchor="middle" fontSize="7" fontFamily="Share Tech Mono" fill={bypassPos===2?HOT:HOT}>VBP</text>
      <text x="420" y="289" textAnchor="middle" fontSize="7" fontFamily="Share Tech Mono" fill={bypassPos===2?HOT:HOT}>
        {bypassPos===1?"Pos A":"Pos B"}
      </text>

      {/* â”€â”€ POS A: VBP bottom â†’ down â†’ Collecteur commun 1 â”€â”€ */}
      {bypassPos === 1 && <>
        <line x1="420" y1="282" x2="420" y2="302" stroke={col(flowPosA,HOT)} strokeWidth="2.5" className={p(flowPosA)}/>
        <text x="427" y="298" fontSize="7" fill={HOT} fontFamily="Share Tech Mono">Pos Aâ†’Collect.</text>
      </>}

      {/* â”€â”€ POS B: VBP â†’ right â†’ merges into distribution trunk before split â”€â”€ */}
      {bypassPos === 2 && <>
        {/* Horizontal trunk: VBP east x=432 â†’ join distribution trunk at x=800, y=270 */}
        <line x1="432" y1="270" x2="800" y2="270" stroke={col(flowPosB,HOT)} strokeWidth="3" className={p(flowPosB)}/>
        {/* Drop down to meet the CSâ†’OP split node at y=340 */}
        <line x1="800" y1="270" x2="800" y2="340" stroke={col(flowPosB,HOT)} strokeWidth="3" className={p(flowPosB)}/>
        {/* Label */}
        <text x="520" y="263" fontSize="7" fill={HOT} fontFamily="Share Tech Mono">Pos B â€” Direct OP1 + OP2</text>
        {/* Dot at merge point */}
        <circle cx="800" cy="340" r="5" fill={flowPosB?HOT:"#1f3050"}/>
      </>}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          COLLECTEUR COMMUN 1  (oval node)
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <ellipse cx="420" cy="320" rx="45" ry="18" fill="#0f1520" stroke={col(flowColl,HOT)} strokeWidth="1.5"/>
      <text x="420" y="317" textAnchor="middle" fontSize="7" fontFamily="Share Tech Mono" fill={flowColl?HOT:"#4a6080"}>Collecteur</text>
      <text x="420" y="327" textAnchor="middle" fontSize="7" fontFamily="Share Tech Mono" fill={flowColl?HOT:"#4a6080"}>Commun 1</text>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          COLLECTEUR â†’ V-ICS â†’ CS inlet
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {/* Right from collecteur ellipse edge x=465, y=320 â†’ right to x=560 */}
      <line x1="465" y1="320" x2="560" y2="320" stroke={col(flowColl,HOT)} strokeWidth="2.5" className={p(flowColl)}/>
      {/* Up x=560 from y=320 to y=68 (CS left wall) */}
      <line x1="560" y1="320" x2="560" y2="68" stroke={col(flowColl,HOT)} strokeWidth="2.5" className={p(flowColl)}/>
      {/* Right into CS left wall */}
      <line x1="560" y1="68" x2="590" y2="68" stroke={col(flowColl,HOT)} strokeWidth="2.5" className={p(flowColl)}/>
      {/* V-ICS valve label on the vertical segment */}
      <polygon points="553,220 567,220 560,232" fill="#0f1520" stroke={col(flowColl,HOT)} strokeWidth="1.5"/>
      <polygon points="553,232 567,232 560,220" fill="#0f1520" stroke={col(flowColl,HOT)} strokeWidth="1.5"/>
      <text x="570" y="229" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-ICS</text>
      {/* FIT-ICS circle badge */}
      <circle cx="560" cy="270" r="9" fill="#0f1520" stroke={col(flowColl,HOT)} strokeWidth="1"/>
      <text x="560" y="273" textAnchor="middle" fontSize="6" fill={flowColl?HOT:"#4a6080"} fontFamily="Share Tech Mono">FIT</text>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          CS OUTLET â†’ V-SCS â†’ FIT â†’ splits â†’ OP1 / OP2
          Purple (distribution) per P&ID legend
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {/* CS bottom outlet â†’ down */}
      <line x1="655" y1="238" x2="655" y2="310" stroke={col(flowCSout,DIST)} strokeWidth="2.5" className={p(flowCSout)}/>
      {/* V-SCS valve */}
      <polygon points="648,310 662,310 655,322" fill="#0f1520" stroke={col(flowCSout,DIST)} strokeWidth="1.5"/>
      <polygon points="648,322 662,322 655,310" fill="#0f1520" stroke={col(flowCSout,DIST)} strokeWidth="1.5"/>
      <text x="665" y="319" fontSize="7" fill="#4a6080" fontFamily="Share Tech Mono">V-SCS</text>
      {/* Horizontal to FIT */}
      <line x1="655" y1="322" x2="655" y2="340" stroke={col(flowCSout,DIST)} strokeWidth="2.5" className={p(flowCSout)}/>
      <line x1="655" y1="340" x2="760" y2="340" stroke={col(flowCSout,DIST)} strokeWidth="2.5" className={p(flowCSout)}/>
      {/* FIT flowmeter */}
      <circle cx="776" cy="340" r="10" fill="#0f1520" stroke={col(flowCSout,DIST)} strokeWidth="1.5"/>
      <text x="776" y="343" textAnchor="middle" fontSize="7" fill={flowCSout?DIST:"#4a6080"} fontFamily="Share Tech Mono">FIT</text>

      {/* â”€â”€ After FIT: split node at x=800, y=340 â”€â”€ */}
      <line x1="786" y1="340" x2="820" y2="340" stroke={col(flowCSout,DIST)} strokeWidth="2.5" className={p(flowCSout)}/>
      <circle cx="820" cy="340" r="5" fill={flowCSout?DIST:"#1f3050"}/>

      {/* Branch UP â†’ OP1 at y=370 */}
      <line x1="820" y1="335" x2="820" y2="370" stroke={col(flowOP1,DIST)} strokeWidth="2.5" className={p(flowOP1)}/>
      <line x1="820" y1="370" x2="858" y2="370" stroke={col(flowOP1,DIST)} strokeWidth="2.5" className={p(flowOP1)}/>
      {/* PO1 valve on OP1 line */}
      <polygon points="858,363 870,370 858,377" fill="#0f1520" stroke={col(flowOP1,DIST)} strokeWidth="1.5"/>
      <polygon points="870,363 858,370 870,377" fill="#0f1520" stroke={col(flowOP1,DIST)} strokeWidth="1.5"/>
      <text x="864" y="362" textAnchor="middle" fontSize="6" fill={flowOP1?DIST:"#4a6080"} fontFamily="Share Tech Mono">{valveOP1}%</text>

      {/* Branch DOWN â†’ OP2 at y=420 */}
      <line x1="820" y1="345" x2="820" y2="420" stroke={col(flowOP2,DIST)} strokeWidth="2.5" className={p(flowOP2)}/>
      <line x1="820" y1="420" x2="858" y2="420" stroke={col(flowOP2,DIST)} strokeWidth="2.5" className={p(flowOP2)}/>
      {/* PO2 valve on OP2 line */}
      <polygon points="858,413 870,420 858,427" fill="#0f1520" stroke={col(flowOP2,DIST)} strokeWidth="1.5"/>
      <polygon points="870,413 858,420 870,427" fill="#0f1520" stroke={col(flowOP2,DIST)} strokeWidth="1.5"/>
      <text x="864" y="412" textAnchor="middle" fontSize="6" fill={flowOP2?DIST:"#4a6080"} fontFamily="Share Tech Mono">{valveOP2}%</text>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          OP1 BOX
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="872" y="350" width="118" height="42" fill="#0f1520" stroke={flowOP1?DIST:"#1f3050"} strokeWidth="1.5" rx="3"/>
      <text x="931" y="369" textAnchor="middle" fontSize="11" fontFamily="Share Tech Mono" fill={DIST}>OP 1</text>
      <text x="931" y="381" textAnchor="middle" fontSize="7" fill="#c8d8e8">
        {demands.OP1.state===DEMAND_STATES.NONE ? "INACTIF" : demands.OP1.volDelivered.toFixed(0)+"L/"+demands.OP1.vol+"L Â· "+flowSetOP1+"%"}
      </text>
      <text x="931" y="390" textAnchor="middle" fontSize="7" fill={demands.OP1.assignedTo==="CS"?"#00e676":flowOP1?DIST:"#4a6080"}>
        {demands.OP1.state===DEMAND_STATES.NONE ? "â€”" : demands.OP1.assignedTo==="CS" ? "CS" : demands.OP1.state.substring(0,16)}
      </text>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          OP2 BOX
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="872" y="400" width="118" height="42" fill="#0f1520" stroke={flowOP2?DIST:"#1f3050"} strokeWidth="1.5" rx="3"/>
      <text x="931" y="419" textAnchor="middle" fontSize="11" fontFamily="Share Tech Mono" fill={DIST}>OP 2</text>
      <text x="931" y="431" textAnchor="middle" fontSize="7" fill="#c8d8e8">
        {demands.OP2.state===DEMAND_STATES.NONE ? "INACTIF" : demands.OP2.volDelivered.toFixed(0)+"L/"+demands.OP2.vol+"L Â· "+flowSetOP2+"%"}
      </text>
      <text x="931" y="440" textAnchor="middle" fontSize="7" fill={demands.OP2.assignedTo==="CS"?"#00e676":flowOP2?DIST:"#4a6080"}>
        {demands.OP2.state===DEMAND_STATES.NONE ? "â€”" : demands.OP2.assignedTo==="CS" ? "CS" : demands.OP2.state.substring(0,16)}
      </text>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          LEGEND
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      <rect x="10" y="458" width="14" height="4" fill={COLD}/>
      <text x="28" y="465" fontSize="8" fill="#4a6080">Eau froide purifiÃ©e</text>
      <rect x="140" y="458" width="14" height="4" fill={HOT}/>
      <text x="158" y="465" fontSize="8" fill="#4a6080">Eau chaude â€” C1/C2/Bypassâ†’CSâ†’OP</text>
      <rect x="400" y="458" width="14" height="4" fill={DIST}/>
      <text x="418" y="465" fontSize="8" fill="#4a6080">Distribution CS â†’ OP1 / OP2</text>
      <rect x="620" y="458" width="14" height="4" fill={COLD}/>
      <text x="638" y="465" fontSize="8" fill="#4a6080">Source correction CS</text>
      <rect x="800" y="458" width="14" height="4" fill="#1f3050"/>
      <text x="818" y="465" fontSize="8" fill="#4a6080">Circuit inactif</text>
    </svg>
  );
}

// â”€â”€â”€ TIA VARIABLES â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const TIA_VARS = [
  // C1
  { name: "P101-CMD", type: "Int", addr: "%QW0", role: "Vanne entrÃ©e cuve 1", cat: "C1" },
  { name: "PT100-C1", type: "Int", addr: "%IW0", role: "Capteur tempÃ©rature cuve 1", cat: "C1" },
  { name: "CEP101", type: "Int", addr: "%IW4", role: "Capteur position entrÃ©e cuve 1", cat: "C1" },
  { name: "P102-CMD", type: "Int", addr: "%QW126", role: "Vanne sortie cuve 1", cat: "C1" },
  { name: "CSP102", type: "Int", addr: "%IW8", role: "Capteur position sortie cuve 1", cat: "C1" },
  { name: "H-C1", type: "Int", addr: "%QW2", role: "RÃ©sistance cuve 1", cat: "C1" },
  { name: "LL-C1", type: "Bool", addr: "%I10.2", role: "Capteur bas niveau cuve 1", cat: "C1" },
  { name: "L-C1", type: "Int", addr: "%IW2", role: "Capteur niveau cuve 1", cat: "C1" },
  { name: "HL-C1", type: "Bool", addr: "%I10.3", role: "Capteur haut niveau cuve 1", cat: "C1" },
  { name: "MC1", type: "Bool", addr: "%Q5.0", role: "MÃ©langeur cuve 1", cat: "C1" },
  { name: "LHC1", type: "Bool", addr: "%Q4.0", role: "Alarme haut niveau cuve 1", cat: "C1" },
  { name: "LLC1", type: "Bool", addr: "%Q4.1", role: "Alarme bas niveau cuve 1", cat: "C1" },
  { name: "PRE C1", type: "Real", addr: "%MD0", role: "Pression entrÃ©e cuve 1", cat: "C1" },
  { name: "TEMP C1", type: "Real", addr: "%MD1", role: "TempÃ©rature cuve 1", cat: "C1" },
  { name: "NIVEAU CUVE 1", type: "Real", addr: "%MD2", role: "Niveau cuve 1", cat: "C1" },
  { name: "PRS C1", type: "Real", addr: "%MD3", role: "Pression sortie cuve 1", cat: "C1" },
  { name: "TC1", type: "Real", addr: "%MD21", role: "TempÃ©rature calculÃ©e/simulation C1", cat: "C1" },
  { name: "NC1", type: "Real", addr: "%MD22", role: "Niveau calculÃ©/simulation C1", cat: "C1" },
  // C2
  { name: "P201-CMD", type: "Int", addr: "%QW128", role: "Vanne entrÃ©e cuve 2", cat: "C2" },
  { name: "PT100-C2", type: "Int", addr: "%IW6", role: "Capteur tempÃ©rature cuve 2", cat: "C2" },
  { name: "CEP201", type: "Int", addr: "%IW126", role: "Capteur position entrÃ©e cuve 2", cat: "C2" },
  { name: "P202-CMD", type: "Int", addr: "%QW132", role: "Vanne sortie cuve 2", cat: "C2" },
  { name: "H-C2", type: "Int", addr: "%QW130", role: "RÃ©sistance cuve 2", cat: "C2" },
  { name: "LL-C2", type: "Bool", addr: "%I10.4", role: "Capteur bas niveau cuve 2", cat: "C2" },
  { name: "L-C2", type: "Int", addr: "%IW124", role: "Capteur niveau cuve 2", cat: "C2" },
  { name: "HL-C2", type: "Bool", addr: "%I10.5", role: "Capteur haut niveau cuve 2", cat: "C2" },
  { name: "MC2", type: "Bool", addr: "%Q5.1", role: "MÃ©langeur cuve 2", cat: "C2" },
  { name: "TEMP C2", type: "Real", addr: "%MD5", role: "TempÃ©rature cuve 2", cat: "C2" },
  { name: "NIVEAU CUVE 2", type: "Real", addr: "%MD6", role: "Niveau cuve 2", cat: "C2" },
  { name: "TC2", type: "Real", addr: "%MD25", role: "TempÃ©rature calculÃ©e/simulation C2", cat: "C2" },
  // CS
  { name: "P301-CMD", type: "Int", addr: "%QW134", role: "Vanne entrÃ©e cuve stockage", cat: "CS" },
  { name: "P303-CMD", type: "Int", addr: "%QW138", role: "Source purifiÃ©e / correction CS", cat: "CS" },
  { name: "PT100-C3", type: "Int", addr: "%IW130", role: "Capteur tempÃ©rature cuve stockage", cat: "CS" },
  { name: "LL-C3", type: "Bool", addr: "%I10.6", role: "Capteur bas niveau cuve stockage", cat: "CS" },
  { name: "L-C3", type: "Int", addr: "%IW132", role: "Capteur niveau cuve stockage", cat: "CS" },
  { name: "HL-C3", type: "Bool", addr: "%I10.7", role: "Capteur haut niveau cuve stockage", cat: "CS" },
  { name: "H-C3", type: "Int", addr: "%QW136", role: "RÃ©sistance cuve stockage", cat: "CS" },
  { name: "MCS", type: "Bool", addr: "%Q5.2", role: "MÃ©langeur cuve stockage", cat: "CS" },
  { name: "TEMP CS", type: "Real", addr: "%MD9", role: "TempÃ©rature cuve stockage", cat: "CS" },
  { name: "NIVEAU CUVE STOCKAGE", type: "Real", addr: "%MD10", role: "Niveau cuve stockage", cat: "CS" },
  // Bypass + OP
  { name: "VB", type: "Int", addr: "%QW140", role: "Vanne bypass", cat: "OP" },
  { name: "PO1-CMD", type: "Int", addr: "%QW142", role: "Vanne entrÃ©e opÃ©rateur 1", cat: "OP" },
  { name: "PO2-CMD", type: "Int", addr: "%QW144", role: "Vanne entrÃ©e opÃ©rateur 2", cat: "OP" },
  { name: "PRE O1", type: "Real", addr: "%MD12", role: "Pression entrÃ©e opÃ©rateur 1", cat: "OP" },
  { name: "PRE O2", type: "Real", addr: "%MD13", role: "Pression entrÃ©e opÃ©rateur 2", cat: "OP" },
  // General
  { name: "BUTTON MARCHE", type: "Bool", addr: "%I10.0", role: "Bouton marche", cat: "GEN" },
  { name: "ARRET D'URGENCE", type: "Bool", addr: "%I10.1", role: "ArrÃªt d'urgence", cat: "GEN" },
  { name: "MODE_AUTO", type: "Bool", addr: "%M20.0", role: "Mode automatique actif", cat: "GEN" },
  { name: "MODE_MANUEL", type: "Bool", addr: "%M20.1", role: "Mode manuel sÃ©curisÃ© actif", cat: "GEN" },
  { name: "HEARTBEAT_IHM", type: "Bool", addr: "%M20.2", role: "Battement communication IHM", cat: "GEN" },
  { name: "DEFAUT_HEARTBEAT", type: "Bool", addr: "%M20.3", role: "Perte heartbeat supervision", cat: "GEN" },
  { name: "OPCUA_LINK", type: "Bool", addr: "%M20.4", role: "Interface liÃ©e au serveur OPC UA rÃ©el", cat: "GEN" },
  { name: "DEFAUT_OPCUA", type: "Bool", addr: "%M20.5", role: "Alarme liaison OPC UA absente", cat: "GEN" },
  { name: "CONSIGNE", type: "Real", addr: "%MD46", role: "Consigne gÃ©nÃ©rale", cat: "GEN" },
  { name: "Clock_1Hz", type: "Bool", addr: "%M0.5", role: "Horloge 1 Hz", cat: "GEN" },
  { name: "Tag_1", type: "Word", addr: "%QW124", role: "Variable gÃ©nÃ©rique", cat: "GEN" },
  { name: "Tag_2", type: "Word", addr: "%QW146", role: "Variable gÃ©nÃ©rique", cat: "GEN" },
];

const PLC_ANALOG_MAX = 27648;

function numOr(value, fallback = 0) {
  const n = Number.parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rawToReal(rawValue, minReal, maxReal) {
  const raw = clampNumber(numOr(rawValue), 0, PLC_ANALOG_MAX);
  const min = numOr(minReal);
  const max = numOr(maxReal, 100);
  return min + (raw / PLC_ANALOG_MAX) * (max - min);
}

function realToRaw(realValue, minReal, maxReal) {
  const min = numOr(minReal);
  const max = numOr(maxReal, 100);
  if (max === min) return 0;
  const real = clampNumber(numOr(realValue), Math.min(min, max), Math.max(min, max));
  return Math.round(((real - min) / (max - min)) * PLC_ANALOG_MAX);
}

function fmt(value, digits = 2) {
  const n = numOr(value);
  return n.toFixed(digits);
}

function getDigitalPlcValue(v, state, tank) {
  if (tank) {
    if (v.name.startsWith("LL-")) return tank.levelLow;
    if (v.name.startsWith("HL-")) return tank.levelHigh;
    if (v.name.startsWith("MC") || v.name === "MCS") return tank.mixerOn;
    if (v.name.startsWith("LHC")) return tank.alarmHighLevel;
    if (v.name.startsWith("LLC")) return tank.alarmLowLevel;
  }
  if (v.name === "BUTTON MARCHE") return state.running;
  if (v.name === "ARRET D'URGENCE") return state.emergency;
  if (v.name === "MODE_AUTO") return state.mode === SYSTEM_MODES.AUTO;
  if (v.name === "MODE_MANUEL") return state.mode === SYSTEM_MODES.MANUAL;
  if (v.name === "HEARTBEAT_IHM") return state.heartbeat.ok && state.heartbeat.pulse;
  if (v.name === "DEFAUT_HEARTBEAT") return !state.heartbeat.ok;
  if (v.name === "OPCUA_LINK") return !!state.opcua?.connected;
  if (v.name === "DEFAUT_OPCUA") return !state.opcua?.connected;
  if (v.name === "Clock_1Hz") return state.heartbeat.pulse;
  return false;
}

function getAnalogPlcValue(v, state, tank) {
  let real = 0;
  let min = 0;
  let max = 100;
  let unit = "%";
  let digits = 1;

  if (tank) {
    if (v.name.startsWith("PT100") || v.name.startsWith("TEMP") || v.name.startsWith("TC")) {
      real = tank.temp;
      min = 0;
      max = 100;
      unit = "Â°C";
      digits = 2;
    } else if (v.name.startsWith("L-") || v.name.startsWith("NIVEAU") || v.name.startsWith("NC")) {
      real = tank.vol;
      min = 0;
      max = tank.opMaxVol;
      unit = "L";
      digits = 1;
    } else if (v.name.startsWith("PRE") || v.name.startsWith("PRS")) {
      real = tank.pressure;
      min = 0;
      max = 6;
      unit = "bar";
      digits = 3;
    } else if (v.name.startsWith("H-")) {
      real = tank.heaterOn ? tank.heaterPower : 0;
      unit = "%";
    } else if (v.name.startsWith("P101") || v.name.startsWith("P201") || v.name.startsWith("P301") || v.name.startsWith("CEP")) {
      real = tank.valveIn;
      unit = "%";
    } else if (v.name.startsWith("P102") || v.name.startsWith("P202") || v.name.startsWith("P302") || v.name.startsWith("CSP")) {
      real = tank.valveOut;
      unit = "%";
    }
  }

  if (v.name === "VB") {
    real = state.bypassPos;
    min = 0;
    max = 2;
    unit = "pos";
    digits = 0;
  }
  if (v.name === "P303-CMD") real = state.csCorrection?.active ? state.csCorrection.valve : (state.pumpOpenings?.CS_SOURCE ?? PUMP_DEFAULTS.CS_SOURCE);
  if (v.name === "PO1-CMD") real = state.valveOP1;
  if (v.name === "PO2-CMD") real = state.valveOP2;
  if (v.name === "PRE O1") {
    real = state.pressureOP1;
    min = 0;
    max = 6;
    unit = "bar";
    digits = 3;
  }
  if (v.name === "PRE O2") {
    real = state.pressureOP2;
    min = 0;
    max = 6;
    unit = "bar";
    digits = 3;
  }
  if (v.name === "CONSIGNE") {
    real = state.tanks.CS.setpoint;
    min = 0;
    max = 100;
    unit = "Â°C";
    digits = 2;
  }
  if (v.name === "OPCUA_LINK" || v.name === "DEFAUT_OPCUA") {
    real = v.name === "OPCUA_LINK" ? (state.opcua?.connected ? 1 : 0) : (state.opcua?.connected ? 0 : 1);
    min = 0;
    max = 1;
    unit = "bool";
    digits = 0;
  }
  if (v.name === "Tag_1" || v.name === "Tag_2") {
    real = 0;
    min = 0;
    max = 65535;
    unit = "word";
    digits = 0;
  }

  return { real, min, max, unit, digits };
}

function getPlcSimRow(v, state) {
  const tank = v.cat === "C1" ? state.tanks.C1 : v.cat === "C2" ? state.tanks.C2 : v.cat === "CS" ? state.tanks.CS : null;

  if (v.type === "Bool") {
    const bit = getDigitalPlcValue(v, state, tank);
    return {
      ...v,
      rawText: bit ? "1 / TRUE" : "0 / FALSE",
      realText: bit ? "1.000" : "0.000",
      unit: "BOOL",
      scaleText: "Digital 0/1",
      tone: bit ? "on" : "off",
    };
  }

  const analog = getAnalogPlcValue(v, state, tank);
  const raw = v.type === "Word"
    ? Math.round(clampNumber(analog.real, 0, analog.max))
    : realToRaw(analog.real, analog.min, analog.max);
  const real = v.type === "Word" ? analog.real : rawToReal(raw, analog.min, analog.max);
  const tankFault = tank?.fault;

  return {
    ...v,
    rawText: String(raw),
    realText: `${fmt(real, analog.digits)} ${analog.unit}`,
    unit: analog.unit,
    scaleText: v.type === "Word" ? `WORD direct 0..${analog.max}` : `0..${PLC_ANALOG_MAX} = ${analog.min}..${analog.max} ${analog.unit}`,
    tone: tankFault ? "err" : raw > 0 ? "on" : "off",
  };
}

function PlcSimPanel({ state, filter, onFilterChange }) {
  const [rawInput, setRawInput] = useState("13824");
  const [realInput, setRealInput] = useState("50");
  const [minInput, setMinInput] = useState("0");
  const [maxInput, setMaxInput] = useState("100");

  const realFromRaw = rawToReal(rawInput, minInput, maxInput);
  const rawFromReal = realToRaw(realInput, minInput, maxInput);
  const rows = TIA_VARS
    .filter((v) => filter === "ALL" || v.cat === filter)
    .map((v) => getPlcSimRow(v, state));

  return (
    <div className="plcsim-page">
      <div className="plcsim-top">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">FenÃªtre PLCSIM</span>
            <span className={`hmi-mode ${state.running ? "auto" : "manual"}`}>{state.running ? "RUN" : "STOP"}</span>
          </div>
          <div className="panel-body">
            <div className="plcsim-status">
              <div className="plcsim-status-item">
                <div className="plcsim-label">Mode CPU</div>
                <div className={`plcsim-value ${state.running ? "ok" : "err"}`}>{state.running ? "RUN" : "STOP"}</div>
              </div>
              <div className="plcsim-status-item">
                <div className="plcsim-label">Mode systÃ¨me</div>
                <div className="plcsim-value">{state.mode}</div>
              </div>
              <div className="plcsim-status-item">
                <div className="plcsim-label">Heartbeat</div>
                <div className={`plcsim-value ${state.heartbeat.ok ? "ok" : "err"}`}>{state.heartbeat.ok ? (state.heartbeat.pulse ? "1" : "0") : "PERDU"}</div>
              </div>
              <div className="plcsim-status-item">
                <div className="plcsim-label">Cycle</div>
                <div className="plcsim-value">{TICK_MS} ms</div>
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">Convertisseur INT / REAL</span></div>
          <div className="panel-body">
            <div className="plcsim-converter">
              <label>
                <div className="plcsim-label">INT brut</div>
                <input type="number" min="0" max={PLC_ANALOG_MAX} value={rawInput} onChange={(e) => setRawInput(e.target.value)} />
              </label>
              <label>
                <div className="plcsim-label">REAL min</div>
                <input type="number" value={minInput} onChange={(e) => setMinInput(e.target.value)} />
              </label>
              <label>
                <div className="plcsim-label">REAL max</div>
                <input type="number" value={maxInput} onChange={(e) => setMaxInput(e.target.value)} />
              </label>
              <div className="plcsim-result">
                <div className="plcsim-label">REAL converti</div>
                {fmt(realFromRaw, 3)}
              </div>
              <label>
                <div className="plcsim-label">REAL test</div>
                <input type="number" value={realInput} onChange={(e) => setRealInput(e.target.value)} />
              </label>
              <div className="plcsim-result">
                <div className="plcsim-label">INT calculÃ©</div>
                {rawFromReal}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Table live PLC â€” INT brut vers REAL</span>
          <div className="plcsim-filters">
            {["ALL", "C1", "C2", "CS", "OP", "GEN"].map((f) => (
              <button key={f} className={`btn-maint${filter === f ? " btn-primary" : ""}`} onClick={() => onFilterChange(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body" style={{ padding: 0 }}>
          <div className="scrollable-table plcsim-table-wrap">
            <table className="tia-table plcsim-table">
              <thead>
                <tr>
                  <th>Ã‰tat</th>
                  <th>Variable</th>
                  <th>Adresse</th>
                  <th>Type PLC</th>
                  <th>Brut PLC</th>
                  <th>REAL converti</th>
                  <th>UnitÃ©</th>
                  <th>Ã‰chelle</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`plcsim-${row.name}`}>
                    <td><span className={`led-dot ${row.tone}`} /></td>
                    <td style={{ color: "var(--accent)", fontWeight: 700 }}>{row.name}</td>
                    <td>{row.addr}</td>
                    <td>{row.type}</td>
                    <td className="raw">{row.rawText}</td>
                    <td className="real">{row.realText}</td>
                    <td>{row.unit}</td>
                    <td className="scale">{row.scaleText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// â”€â”€â”€ MAIN APP â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function SimulationPanel({
  state,
  onScenario,
  onSetTankInput,
  onInjectTankFault,
  onClearTankFault,
  onGlobalAction,
  onSetPumpValue,
}) {
  const tankFaults = [
    ["sensor", "Defaut PT100"],
    ["level", "Defaut niveau analog."],
    ["flow", "Defaut debitmetre"],
    ["pump", "Defaut pompe"],
    ["mixer", "Defaut melangeur"],
    ["pressure", "Surpression"],
    ["lowLevel", "Niveau bas"],
    ["highLevel", "Niveau haut"],
  ];

  const scenarios = [
    ["reset", "Remise etat initial"],
    ["nominal", "Systeme nominal"],
    ["op1", "Cycle OP1 120L / 75C"],
    ["op2", "Cycle OP2 90L / 65C"],
    ["emergency", "Arret urgence"],
    ["resume", "Rearmement / reprise"],
  ];

  return (
    <div className="simulation-page">
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Partie Simulation - banc de test entrees / defauts</span>
          <span className={`hmi-mode ${state.running && !state.emergency ? "auto" : "manual"}`}>
            {state.emergency ? "URGENCE" : state.running ? "RUN" : "STOP"}
          </span>
        </div>
        <div className="panel-body">
          <div className="grid-3">
            <div className="simulation-kpi">
              <div className="maint-item-label">Etat process</div>
              <div className={`simulation-kpi-value ${state.running ? "ok" : "err"}`}>{state.running ? "EN MARCHE" : "ARRET"}</div>
            </div>
            <div className="simulation-kpi">
              <div className="maint-item-label">Defauts actifs</div>
              <div className={`simulation-kpi-value ${state.alarms.filter((a) => !a.acked).length ? "warn" : "ok"}`}>
                {state.alarms.filter((a) => !a.acked).length}
              </div>
            </div>
            <div className="simulation-kpi">
              <div className="maint-item-label">Liaison / heartbeat</div>
              <div className={`simulation-kpi-value ${state.heartbeat.ok && state.opcua?.connected ? "ok" : "warn"}`}>
                HB {state.heartbeat.ok ? "OK" : "PERDU"} / OPC {state.opcua?.connected ? "OK" : "OFF"}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Scenarios rapides</span></div>
        <div className="panel-body simulation-actions">
          {scenarios.map(([key, label]) => (
            <button key={key} className={key === "emergency" ? "btn-estop" : "btn-maint"} onClick={() => onScenario(key)}>
              {label}
            </button>
          ))}
          <button className="btn-maint" onClick={() => onGlobalAction("modeAuto")}>Mode AUTO</button>
          <button className="btn-maint" onClick={() => onGlobalAction("modeManual")}>Mode MANUEL</button>
          <button className="btn-maint" onClick={() => onGlobalAction("opcuaOn")}>OPC UA OK</button>
          <button className="btn-maint danger" onClick={() => onGlobalAction("opcuaOff")}>OPC UA OFF</button>
          <button className="btn-maint" onClick={() => onGlobalAction("heartbeatOk")}>Heartbeat OK</button>
          <button className="btn-maint danger" onClick={() => onGlobalAction("heartbeatLost")}>Heartbeat perdu</button>
          <button className="btn-maint danger" onClick={() => onGlobalAction("bypassFault")}>Defaut bypass</button>
          <button className="btn-maint" onClick={() => onGlobalAction("bypassOk")}>Bypass OK</button>
        </div>
      </div>

      <div className="grid-3">
        {["C1", "C2", "CS"].map((tid) => {
          const tank = state.tanks[tid];
          return (
            <div key={`sim-${tid}`} className={`panel${tank.fault ? " tank-card fault" : ""}`}>
              <div className="panel-header">
                <span className="panel-title">Entrees analogiques {tid}</span>
                <span className={`indicator ${tank.fault ? "err" : "on"}`}>{tank.state}</span>
              </div>
              <div className="panel-body">
                <div className="simulation-slider">
                  <div className="simulation-slider-head">
                    <span>Niveau / volume</span>
                    <strong>{tank.vol.toFixed(1)} L</strong>
                  </div>
                  <input type="range" min="0" max={tank.maxVol} step="1" value={tank.vol}
                    onChange={(e) => onSetTankInput(tid, "vol", e.target.value)} />
                </div>
                <div className="simulation-slider">
                  <div className="simulation-slider-head">
                    <span>Temperature capteur</span>
                    <strong>{tank.temp.toFixed(1)} C</strong>
                  </div>
                  <input type="range" min="0" max="110" step="1" value={tank.temp}
                    onChange={(e) => onSetTankInput(tid, "temp", e.target.value)} />
                </div>
                <div className="simulation-slider">
                  <div className="simulation-slider-head">
                    <span>Pression capteur</span>
                    <strong>{tank.pressure.toFixed(2)} bar</strong>
                  </div>
                  <input type="range" min="0" max="6" step="0.1" value={tank.pressure}
                    onChange={(e) => onSetTankInput(tid, "pressure", e.target.value)} />
                </div>
                <div className="indicator-row">
                  <span className={`indicator ${tank.levelLow ? "on" : "err"}`}>LL {tank.levelLow ? "OK" : "BAS"}</span>
                  <span className={`indicator ${tank.levelHigh ? "warn" : "off"}`}>HL {tank.levelHigh ? "HAUT" : "NORMAL"}</span>
                  <span className={`indicator ${tank.heaterOn ? "warn" : "off"}`}>CHAUF {tank.heaterPower}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Injection des defauts cuves</span></div>
        <div className="panel-body">
          <div className="maint-grid">
            {["C1", "C2", "CS"].map((tid) => (
              <div key={`fault-${tid}`} className="maint-item">
                <div className="maint-item-label">Cuve {tid}</div>
                <div className="simulation-actions compact">
                  {tankFaults.map(([faultKey, label]) => (
                    <button key={`${tid}-${faultKey}`} className="btn-maint danger" onClick={() => onInjectTankFault(tid, faultKey)}>
                      {label}
                    </button>
                  ))}
                  <button className="btn-maint" onClick={() => onClearTankFault(tid)}>Effacer {tid}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Commandes actionneurs / sorties</span></div>
        <div className="panel-body">
          <div className="pump-grid">
            {PUMP_CHANNELS.map((pump) => {
              const value = state.pumpOpenings?.[pump.key] ?? PUMP_DEFAULTS[pump.key] ?? 0;
              return (
                <div key={`sim-pump-${pump.key}`} className="pump-control">
                  <div className="pump-control-head">
                    <span className="pump-name">{pump.label}</span>
                    <span className="pump-value">{value}%</span>
                  </div>
                  <input type="range" min="0" max="100" step="5" value={value}
                    onChange={(e) => onSetPumpValue(pump.key, e.target.value)} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const stationProfile = getStationProfileFromUrl();
  const stationKey = stationProfile?.key || "full";
  const stationLabel = stationProfile?.label || "POSTE COMPLET";
  const [tab, setTab] = useState(stationProfile?.defaultTab || "synoptic");
  const [state, setState] = useState(loadInitialSharedState);
  const [maintUnlocked, setMaintUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [showPinModal, setShowPinModal] = useState(false);
  const [op1Vol, setOp1Vol] = useState("300");
  const [op1Temp, setOp1Temp] = useState("80");
  const [op2Vol, setOp2Vol] = useState("90");
  const [op2Temp, setOp2Temp] = useState("60");
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [demandError, setDemandError] = useState("");
  const [tiaFilter, setTiaFilter] = useState("ALL");
  const [plcFilter, setPlcFilter] = useState("ALL");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [role, setRole] = useState(stationProfile?.role || USER_ROLES.ADMIN);
  const [syncStatus, setSyncStatus] = useState({
    linked: false,
    isLeader: false,
    leaderLabel: "local",
  });
  const timerRef = useRef(null);
  const audioRef = useRef(null);
  const instanceIdRef = useRef(makeInstanceId());
  const sharedVersionRef = useRef(readJsonStorage(SHARED_STATE_KEY)?.version || 0);
  const suppressBroadcastRef = useRef(false);
  const leaderRef = useRef(false);
  const channelRef = useRef(null);

  // Shared state bus between the 3 real-system simulation stations.
  useEffect(() => {
    const applyEnvelope = (envelope) => {
      if (!envelope?.state || envelope.source === instanceIdRef.current) return;
      if ((envelope.version || 0) <= sharedVersionRef.current) return;

      sharedVersionRef.current = envelope.version || Date.now();
      suppressBroadcastRef.current = true;
      setState(normalizeSharedState(envelope.state));
      setSyncStatus((prev) => ({ ...prev, linked: true }));
    };

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      channelRef.current = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channelRef.current.onmessage = (event) => applyEnvelope(event.data);
    }

    const onStorage = (event) => {
      if (event.key !== SHARED_STATE_KEY || !event.newValue) return;
      try {
        applyEnvelope(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed storage from older exports.
      }
    };

    window.addEventListener("storage", onStorage);
    applyEnvelope(readJsonStorage(SHARED_STATE_KEY));

    return () => {
      window.removeEventListener("storage", onStorage);
      if (channelRef.current) channelRef.current.close();
    };
  }, []);

  useEffect(() => {
    if (suppressBroadcastRef.current) {
      suppressBroadcastRef.current = false;
      return;
    }

    const version = Math.max(Date.now(), sharedVersionRef.current + 1);
    sharedVersionRef.current = version;
    const envelope = {
      version,
      source: instanceIdRef.current,
      station: stationKey,
      stationLabel,
      state,
    };

    try {
      window.localStorage.setItem(SHARED_STATE_KEY, JSON.stringify(envelope));
      channelRef.current?.postMessage(envelope);
      setSyncStatus((prev) => ({ ...prev, linked: true }));
    } catch {
      setSyncStatus((prev) => ({ ...prev, linked: false }));
    }
  }, [state, stationKey, stationLabel]);

  useEffect(() => {
    const priority = stationProfile?.processPriority || 1;

    const electLeader = () => {
      const now = Date.now();
      const current = readJsonStorage(PROCESS_LEADER_KEY);
      const stale = !current?.at || now - current.at > 2200;
      const mine = current?.source === instanceIdRef.current;
      const canTakeOver = current && !stale && priority > (current.priority || 0) && now - current.at > 650;

      if (stale || mine || canTakeOver) {
        const leader = {
          source: instanceIdRef.current,
          station: stationKey,
          stationLabel,
          priority,
          at: now,
        };
        window.localStorage.setItem(PROCESS_LEADER_KEY, JSON.stringify(leader));
        leaderRef.current = true;
        setSyncStatus((prev) => ({
          ...prev,
          isLeader: true,
          leaderLabel: stationLabel,
        }));
        return;
      }

      leaderRef.current = false;
      setSyncStatus((prev) => ({
        ...prev,
        isLeader: false,
        leaderLabel: current?.stationLabel || current?.station || "autre poste",
      }));
    };

    electLeader();
    const leaderTimer = setInterval(electLeader, 750);
    return () => clearInterval(leaderTimer);
  }, [stationKey, stationLabel, stationProfile?.processPriority]);

  // Simulation loop: only the elected station advances the process model.
  useEffect(() => {
    timerRef.current = setInterval(() => {
      if (!leaderRef.current) return;
      setState((prev) => simulateTick(prev));
    }, TICK_MS);
    return () => clearInterval(timerRef.current);
  }, []);

  const waterSoundActive =
    state.running &&
    !state.emergency &&
    Object.values(state.tanks).some((t) => t.flowIn > 0 || t.flowOut > 0);
  const pumpSoundActive =
    state.running &&
    !state.emergency &&
    (
      Object.values(state.tanks).some((t) => t.valveIn > 0 || t.valveOut > 0) ||
      state.valveOP1 > 0 ||
      state.valveOP2 > 0
    );
  const alarmSoundActive =
    state.emergency ||
    (state.alarmsEnabled && (!state.opcua?.connected || state.alarms.some((a) => !a.acked && a.severity === "CRITIQUE")));

  useEffect(() => {
    const rig = audioRef.current;
    if (!rig) return;
    setAudioGain(rig, rig.waterGain, soundEnabled && waterSoundActive ? 0.035 : 0);
    setAudioGain(rig, rig.pumpGain, soundEnabled && pumpSoundActive ? 0.018 : 0);
    setAudioGain(rig, rig.alarmGain, soundEnabled && alarmSoundActive ? 0.035 : 0);
  }, [soundEnabled, waterSoundActive, pumpSoundActive, alarmSoundActive]);

  useEffect(() => {
    return () => {
      if (audioRef.current?.ctx) audioRef.current.ctx.close();
    };
  }, []);

  useEffect(() => {
    if (stationProfile && role !== stationProfile.role) {
      setRole(stationProfile.role);
      return;
    }

    const allowedTabs = stationProfile?.tabs || ROLE_TABS[role] || ROLE_TABS[USER_ROLES.ADMIN];
    if (!allowedTabs.includes(tab)) {
      setTab(allowedTabs[0]);
    }
    if (stationProfile || role === USER_ROLES.ADMIN || role === USER_ROLES.MAINTENANCE) {
      setMaintUnlocked(true);
    }
  }, [role, tab, stationProfile]);

  const toggleSound = async () => {
    if (!soundEnabled && !audioRef.current) {
      audioRef.current = createAudioRig();
    }
    if (!soundEnabled && audioRef.current?.ctx?.state === "suspended") {
      await audioRef.current.ctx.resume();
    }
    if (soundEnabled && audioRef.current) {
      setAudioGain(audioRef.current, audioRef.current.waterGain, 0);
      setAudioGain(audioRef.current, audioRef.current.pumpGain, 0);
      setAudioGain(audioRef.current, audioRef.current.alarmGain, 0);
    }
    setSoundEnabled((prev) => !prev);
  };

  const resetEmergencyState = (prev, startAfterReset = true) => {
    const ns = JSON.parse(JSON.stringify(prev));
    ensurePumpState(ns);
    const resume = ns.pumpResumeOpenings || PUMP_DEFAULTS;
    ns.emergency = false;
    ns.running = startAfterReset && ns.heartbeat.ok;
    ns.pumpOpenings = { ...PUMP_DEFAULTS, ...resume };
    ns.flowSetOP1 = ns.pumpOpenings.OP1 ?? PUMP_DEFAULTS.OP1;
    ns.flowSetOP2 = ns.pumpOpenings.OP2 ?? PUMP_DEFAULTS.OP2;
    ns.pumpResumeOpenings = null;
    ns.manualPumpOverride = makePumpOverrideMap(false);
    Object.values(ns.demands).forEach((d) => {
      if (d.waitReason?.includes("URGENCE ACTIVE")) d.waitReason = "Reprise autorisÃ©e â€” attente traitement automatique";
    });
    const alarm = makeAlarm("SYSTÃˆME", ALARM_TYPES.INFO, "INFO", "ArrÃªt d'urgence rÃ©armÃ© â€” reprise systÃ¨me autorisÃ©e");
    ns.alarms = [alarm, ...ns.alarms].slice(0, 200);
    return ns;
  };

  const toggleRun = () => {
    setState((prev) => {
      if (prev.emergency) return resetEmergencyState(prev, true);
      return { ...prev, running: !prev.running };
    });
  };

  const triggerEmergency = () => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      ensurePumpState(ns);
      if (!prev.emergency) {
        ns.pumpResumeOpenings = { ...ns.pumpOpenings };
      }
      ns.emergency = true;
      ns.running = false;
      stopAllActuators(ns, { closePumpCommands: true, clearOverrides: true });
      Object.values(ns.demands).forEach((d) => {
        if (isDemandActive(d)) d.waitReason = "URGENCE ACTIVE â€” traitement en pause";
      });
      const alarm = makeAlarm("SYSTÃˆME", ALARM_TYPES.CRITICAL, "CRITIQUE", "ARRÃŠT D'URGENCE DÃ‰CLENCHÃ‰ â€” toutes pompes, vannes et chauffages arrÃªtÃ©s");
      ns.alarms = [alarm, ...ns.alarms].slice(0, 200);
      return ns;
    });
  };

  const resetEmergency = () => {
    setState((prev) => prev.emergency ? resetEmergencyState(prev, true) : prev);
  };

  const commitDemand = (opKey, vol, temp, confirmed = false) => {
    setState((prev) => {
      if (isDemandActive(prev.demands[opKey])) return prev;
      if (!operatorCanReceive(prev, opKey)) return prev;
      const seq = prev.demandSeq + 1;
      const alarm = makeAlarm(opKey, ALARM_TYPES.INFO, "INFO", `${opKey} : demande reÃ§ue FIFO #${seq} â€” ${vol}L Ã  ${temp}Â°C${confirmed ? " (confirmation HMI)" : ""}`);
      const next = {
        ...prev,
        demandSeq: seq,
        demands: {
          ...prev.demands,
          [opKey]: { state: DEMAND_STATES.PENDING, vol, temp, assignedTo: null, route: null, seq, confirmed, correctionStarted: false, waitReason: "", volDelivered: 0, tempDelivered: 0 },
        },
        operators: {
          ...prev.operators,
          [opKey]: { ...prev.operators[opKey], state: OPERATOR_STATES.WAITING, available: false, activeSeq: seq, workProgress: 0 },
        },
        alarms: [alarm, ...prev.alarms],
      };
      return next.running && !next.emergency ? simulateTick(next) : next;
    });
  };

  const submitDemandValues = (opKey, rawVol, rawTemp) => {
    const vol = numOr(rawVol, 0);
    const temp = numOr(rawTemp, 0);
    setDemandError("");
    if (isNaN(vol) || vol <= 0 || vol > CS_OP_MAX) {
      setDemandError(`Volume invalide : saisir une valeur entre 1 et ${CS_OP_MAX} L.`);
      return;
    }
    if (isNaN(temp) || temp < TEMP_MIN || temp > TEMP_MAX) {
      setDemandError(`TempÃ©rature invalide : la plage autorisÃ©e est ${TEMP_MIN}-${TEMP_MAX} Â°C.`);
      return;
    }
    if (vol > state.tanks.CS.vol) {
      setPendingConfirm({ opKey, vol, temp, available: state.tanks.CS.vol });
      return;
    }
    commitDemand(opKey, vol, temp, false);
  };

  const submitDemand = (opKey) => {
    submitDemandValues(opKey, opKey === "OP1" ? op1Vol : op2Vol, opKey === "OP1" ? op1Temp : op2Temp);
  };

  const confirmPendingDemand = () => {
    if (!pendingConfirm) return;
    commitDemand(pendingConfirm.opKey, pendingConfirm.vol, pendingConfirm.temp, true);
    setPendingConfirm(null);
  };

  const sendMaintenanceRequest = (opKey, text) => {
    setState((prev) => {
      const seq = (prev.hmiTicketSeq || 0) + 1;
      const ticket = {
        id: seq,
        from: opKey,
        text,
        status: "ENVOYÃ‰",
        response: "",
        time: new Date().toLocaleTimeString("fr-FR"),
        responseTime: "",
      };
      const alarm = makeAlarm("HMI", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${opKey} : demande HMI envoyÃ©e Ã  la maintenance`);
      return {
        ...prev,
        hmiTicketSeq: seq,
        hmiTickets: [ticket, ...(prev.hmiTickets || [])].slice(0, 60),
        alarms: [alarm, ...prev.alarms].slice(0, 200),
      };
    });
  };

  const replyHmiTicket = (ticketId, response) => {
    setState((prev) => {
      const ticket = (prev.hmiTickets || []).find((t) => t.id === ticketId);
      const alarm = makeAlarm("HMI", ALARM_TYPES.INFO, "INFO", `Maintenance : rÃ©ponse envoyÃ©e${ticket ? ` Ã  ${ticket.from}` : ""}`);
      return {
        ...prev,
        hmiTickets: (prev.hmiTickets || []).map((t) => t.id === ticketId
          ? { ...t, status: "RÃ‰PONDU", response, responseTime: new Date().toLocaleTimeString("fr-FR") }
          : t),
        alarms: [alarm, ...prev.alarms].slice(0, 200),
      };
    });
  };

  const setOperatorAvailability = (opKey, available) => {
    setState((prev) => {
      if (isDemandActive(prev.demands[opKey])) return prev;
      const alarm = makeAlarm(opKey, ALARM_TYPES.INFO, "INFO", `${opKey} : poste ${available ? "prÃªt Ã  recevoir" : "indisponible"}`);
      return {
        ...prev,
        operators: {
          ...prev.operators,
          [opKey]: {
            ...prev.operators[opKey],
            state: available ? OPERATOR_STATES.READY : OPERATOR_STATES.UNAVAILABLE,
            available,
            workProgress: available ? 0 : prev.operators[opKey].workProgress,
          },
        },
        alarms: [alarm, ...prev.alarms],
      };
    });
  };

  const startOperatorWork = (opKey) => {
    setState((prev) => {
      const op = prev.operators[opKey];
      if (op.state !== OPERATOR_STATES.RECEIVED && op.state !== OPERATOR_STATES.DONE) return prev;
      const alarm = makeAlarm(opKey, ALARM_TYPES.INFO, "INFO", `${opKey} : travail opÃ©rateur dÃ©marrÃ©`);
      return {
        ...prev,
        operators: {
          ...prev.operators,
          [opKey]: { ...op, state: OPERATOR_STATES.WORKING, available: false, workProgress: 0 },
        },
        alarms: [alarm, ...prev.alarms],
      };
    });
  };

  const resetOperatorStation = (opKey) => {
    setState((prev) => {
      if (isDemandActive(prev.demands[opKey])) return prev;
      return {
        ...prev,
        operators: {
          ...prev.operators,
          [opKey]: { ...prev.operators[opKey], state: OPERATOR_STATES.READY, available: true, workProgress: 0, activeSeq: 0 },
        },
      };
    });
  };

  const cancelDemand = (opKey) => {
    setState((prev) => ({
      ...prev,
      demands: { ...prev.demands, [opKey]: makeEmptyDemand() },
      operators: {
        ...prev.operators,
        [opKey]: { ...prev.operators[opKey], state: OPERATOR_STATES.READY, available: true, activeSeq: 0, workProgress: 0 },
      },
    }));
  };

  const ackAlarm = (id) => {
    setState((prev) => ({ ...prev, alarms: prev.alarms.map((a) => a.id === id ? { ...a, acked: true } : a) }));
  };

  const ackAllAlarms = () => {
    setState((prev) => ({ ...prev, alarms: prev.alarms.map((a) => ({ ...a, acked: true })) }));
  };

  const setBypass = (pos) => {
    setState((prev) => {
      const alarm = makeAlarm("VB", ALARM_TYPES.INFO, "INFO", `Bypass changÃ© â€” position ${pos} : ${pos === 1 ? "C2â†’CS" : "C2â†’Distribution"}`);
      const ns = JSON.parse(JSON.stringify(prev));
      ns.bypassPos = pos;
      ns.mode = SYSTEM_MODES.MANUAL;
      ns.running = ns.heartbeat.ok && !ns.emergency;
      return { ...ns, alarms: [alarm, ...prev.alarms] };
    });
  };

  const setPumpOpening = (pumpKey, rawValue) => {
    const value = clampNumber(numOr(rawValue, 0), 0, 100);
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const newAlarms = [];
      ensurePumpState(ns);
      if (ns.emergency && value > 0) {
        newAlarms.push(makeAlarm("SYSTÃˆME", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", "Commande refusÃ©e : URGENCE ACTIVE"));
        return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
      }
      ns.pumpOpenings[pumpKey] = value;
      if (pumpKey === "OP1") ns.flowSetOP1 = value;
      if (pumpKey === "OP2") ns.flowSetOP2 = value;
      if (pumpKey === "CS_SOURCE" && ns.csCorrection?.active) {
        ns.csCorrection.valve = value;
        ns.tanks.CS.valveIn = value;
        if (value === 0) stopCsPurifiedSource(ns);
      }
      if (value === 0) {
        closePumpChannelOutput(ns, pumpKey);
      } else if (ns.manualPumpOverride?.[pumpKey]) {
        applyPumpChannelOutput(ns, pumpKey, value, newAlarms);
      }
      return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
    });
  };

  const togglePumpOverride = (pumpKey, force) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const newAlarms = [];
      ensurePumpState(ns);
      const next = typeof force === "boolean" ? force : !ns.manualPumpOverride[pumpKey];

      if (ns.emergency && next) {
        newAlarms.push(makeAlarm("SYSTÃˆME", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", "Ouverture manuelle refusÃ©e : URGENCE ACTIVE"));
        return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
      }

      ns.manualPumpOverride[pumpKey] = next;
      if (next) {
        const applied = applyPumpChannelOutput(ns, pumpKey, pumpOpening(ns, pumpKey), newAlarms);
        newAlarms.push(makeAlarm("COMMANDE", ALARM_TYPES.INFO, "INFO", `${pumpKey} : ouverture manuelle ON â€” sortie ${applied}%`));
      } else {
        closePumpChannelOutput(ns, pumpKey);
        newAlarms.push(makeAlarm("COMMANDE", ALARM_TYPES.INFO, "INFO", `${pumpKey} : fermeture manuelle â€” retour AUTO`));
      }
      return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
    });
  };

  const toggleAlarmsEnabled = () => {
    setState((prev) => {
      const next = !prev.alarmsEnabled;
      const alarm = makeAlarm("ALARMES", ALARM_TYPES.INFO, "INFO", next ? "Alarmes activÃ©es depuis HMI" : "Alarmes dÃ©sactivÃ©es depuis HMI");
      return { ...prev, alarmsEnabled: next, alarms: [alarm, ...prev.alarms].slice(0, 200) };
    });
  };

  const setSystemMode = (mode) => {
    setState((prev) => {
      const alarm = makeAlarm("SYSTÃˆME", ALARM_TYPES.INFO, "INFO", `Mode ${mode} activÃ©`);
      const ns = JSON.parse(JSON.stringify(prev));
      ns.mode = mode;
      if (mode === SYSTEM_MODES.MANUAL) {
        stopAllActuators(ns);
        ns.running = ns.heartbeat.ok && !ns.emergency;
      }
      return { ...ns, alarms: [alarm, ...prev.alarms] };
    });
  };

  const toggleHeartbeatFault = () => {
    setState((prev) => {
      const nextOk = !prev.heartbeat.ok;
      const alarm = makeAlarm("SUPERVISION", nextOk ? ALARM_TYPES.INFO : ALARM_TYPES.CRITICAL, nextOk ? "INFO" : "CRITIQUE",
        nextOk ? "Heartbeat rÃ©tabli" : "Perte heartbeat simulÃ©e");
      return {
        ...prev,
        heartbeat: { ...prev.heartbeat, ok: nextOk, lostAlarmed: false },
        alarms: [alarm, ...prev.alarms],
      };
    });
  };

  const toggleOpcUaLink = () => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      ensurePumpState(ns);
      const connected = !ns.opcua.connected;
      ns.opcua.connected = connected;
      ns.opcua.lastSeen = connected ? new Date().toLocaleTimeString("fr-FR") : ns.opcua.lastSeen;
      const alarm = makeAlarm(
        "OPC UA",
        connected ? ALARM_TYPES.INFO : ALARM_TYPES.CRITICAL,
        connected ? "INFO" : "CRITIQUE",
        connected ? "Interface liÃ©e au systÃ¨me rÃ©el OPC UA" : "OPC UA NON LIÃ‰ â€” interface isolÃ©e du systÃ¨me rÃ©el"
      );
      return { ...ns, alarms: [alarm, ...ns.alarms].slice(0, 200) };
    });
  };

  const activateManualBypass = (opKey = "OP1") => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const newAlarms = [];
      ensurePumpState(ns);
      if (ns.emergency) {
        newAlarms.push(makeAlarm("VBP", ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", "Bypass manuel refusÃ© : URGENCE ACTIVE"));
        return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
      }
      ns.mode = SYSTEM_MODES.MANUAL;
      ns.running = ns.heartbeat.ok;
      ns.bypassFault = false;
      ns.bypassPos = 2;

      const c2 = ns.tanks.C2;
      if (c2.vol < 180) {
        c2.vol = 220;
        c2.temp = Math.max(c2.temp, 70);
        c2.levelLow = true;
        c2.levelHigh = false;
        c2.state = TANK_STATES.READY;
      }

      ns.pumpOpenings.C2_OUT = Math.max(ns.pumpOpenings.C2_OUT || 0, 75);
      ns.pumpOpenings[opKey] = Math.max(ns.pumpOpenings[opKey] || 0, 80);
      ns.manualPumpOverride.C2_OUT = true;
      ns.manualPumpOverride[opKey] = true;
      applyPumpChannelOutput(ns, "C2_OUT", ns.pumpOpenings.C2_OUT, newAlarms);
      applyPumpChannelOutput(ns, opKey, ns.pumpOpenings[opKey], newAlarms);

      const otherOp = opKey === "OP1" ? "OP2" : "OP1";
      ns.manualPumpOverride[otherOp] = false;
      closePumpChannelOutput(ns, otherOp);
      newAlarms.push(makeAlarm("VBP", ALARM_TYPES.INFO, "INFO", `Bypass manuel activÃ© : C2 â†’ ${opKey}`));
      return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
    });
  };

  // Maintenance actions
  const maintSetpoint = (tankId, val) => {
    setState((prev) => ({
      ...prev,
      tanks: { ...prev.tanks, [tankId]: { ...prev.tanks[tankId], setpoint: parseFloat(val) } },
    }));
  };

  const maintForceFault = (tankId) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const newAlarms = [makeAlarm(tankId, ALARM_TYPES.CRITICAL, "CRITIQUE", `${tankId} : dÃ©faut capteur simulÃ© â€” cuve bloquÃ©e`)];
      ns.tanks[tankId] = {
        ...ns.tanks[tankId],
        fault: true,
        sensorFault: true,
        faultMsg: "DÃ©faut capteur simulÃ©",
        state: TANK_STATES.FAULT,
        heaterOn: false,
        heaterPower: 0,
        valveIn: 0,
        valveOut: 0,
      };
      if (tankId === "CS") applyCsC1StopInterlock(ns, newAlarms, "dÃ©faut PT100 CS");
      return { ...ns, alarms: [...newAlarms, ...prev.alarms] };
    });
  };

  const maintClearFault = (tankId) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const clearTank = (id) => {
        ns.tanks[id] = {
          ...ns.tanks[id],
          fault: false,
          faultMsg: "",
          sensorFault: false,
          levelFault: false,
          pressureFault: false,
          pumpFault: false,
          mixerFault: false,
          flowFault: false,
          state: TANK_STATES.IDLE,
          alarmOverPressure: false,
        };
      };

      clearTank(tankId);
      if (tankId === "CS" && prev.tanks.C1.faultMsg === "ArrÃªt liÃ© CS") {
        clearTank("C1");
      }
      return ns;
    });
  };

  const maintSimPressure = (tankId) => {
    setState((prev) => ({
      ...prev,
      tanks: { ...prev.tanks, [tankId]: { ...prev.tanks[tankId], pressure: 5.0 } },
    }));
  };

  const maintSetValve = (tankId, valveKey, rawValue) => {
    const value = parseInt(rawValue);
    setState((prev) => {
      const t = prev.tanks[tankId];
      const blocked =
        prev.emergency ||
        !prev.heartbeat.ok ||
        t.fault ||
        t.pumpFault ||
        (valveKey === "valveIn" && t.levelHigh) ||
        (valveKey === "valveOut" && !t.levelLow);
      if (blocked) {
        const alarm = makeAlarm(tankId, ALARM_TYPES.PROCESS, "PROCÃ‰DÃ‰", `${tankId} : commande manuelle ${valveKey} bloquÃ©e par sÃ©curitÃ©`);
        return { ...prev, alarms: [alarm, ...prev.alarms] };
      }
      return {
        ...prev,
        tanks: { ...prev.tanks, [tankId]: { ...t, [valveKey]: value } },
      };
    });
  };

  const maintSetTankFault = (tankId, flag, label, critical = false) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const newAlarms = [makeAlarm(tankId, critical ? ALARM_TYPES.CRITICAL : ALARM_TYPES.PROCESS, critical ? "CRITIQUE" : "PROCÃ‰DÃ‰", `${tankId} : ${label}`)];
      const current = ns.tanks[tankId];
      ns.tanks[tankId] = {
        ...current,
        [flag]: true,
        fault: current.fault || critical,
        faultMsg: critical ? label : current.faultMsg,
        heaterOn: critical ? false : current.heaterOn,
        heaterPower: critical ? 0 : current.heaterPower,
        valveIn: critical ? 0 : current.valveIn,
        valveOut: critical ? 0 : current.valveOut,
      };
      if (tankId === "CS" && critical) applyCsC1StopInterlock(ns, newAlarms, label);
      return { ...ns, alarms: [...newAlarms, ...prev.alarms] };
    });
  };

  const toggleBypassFault = () => {
    setState((prev) => {
      const next = !prev.bypassFault;
      const alarm = makeAlarm("VBP", next ? ALARM_TYPES.CRITICAL : ALARM_TYPES.INFO, next ? "CRITIQUE" : "INFO", next ? "DÃ©faut bypass C2 simulÃ©" : "DÃ©faut bypass C2 effacÃ©");
      return { ...prev, bypassFault: next, alarms: [alarm, ...prev.alarms] };
    });
  };

  const applyPidGains = (tankId, gains, label, setpoint) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      ensurePidState(ns);
      ns.pidGains[tankId] = makePidGains(label, gains);
      ns.pidRuntime[tankId] = makePidRuntime();
      ns.tanks[tankId].setpoint = setpoint;
      const alarm = makeAlarm(tankId, ALARM_TYPES.INFO, "INFO", `${tankId} : PID ${label} appliquÃ© â€” Kp ${gains.kp.toFixed(2)} / Ki ${gains.ki.toFixed(2)} / Kd ${gains.kd.toFixed(2)}`);
      return { ...ns, alarms: [alarm, ...prev.alarms] };
    });
  };

  const simulationSetTankInput = (tankId, field, rawValue) => {
    const value = numOr(rawValue, 0);
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const t = ns.tanks[tankId];
      if (!t) return prev;

      if (field === "vol") t.vol = clampNumber(value, 0, t.maxVol);
      if (field === "temp") t.temp = clampNumber(value, 0, 110);
      if (field === "pressure") t.pressure = clampNumber(value, 0, 6);

      t.levelLow = t.vol >= t.maxVol * LEVEL_LOW_PCT;
      t.levelHigh = t.vol >= t.maxVol * 0.95;
      t.alarmLowLevel = !t.levelLow;
      t.alarmHighLevel = t.levelHigh;
      t.alarmOverPressure = t.pressure > 4.5;
      if (!t.fault) t.state = t.vol > 0 ? TANK_STATES.HOLDING : TANK_STATES.IDLE;

      const alarm = makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", `${tankId} : entree ${field} forcee a ${value}`);
      return { ...ns, alarms: [alarm, ...ns.alarms].slice(0, 200) };
    });
  };

  const simulationClearTankFault = (tankId) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const clearTank = (id) => {
        const t = ns.tanks[id];
        if (!t) return;
        t.fault = false;
        t.faultMsg = "";
        t.sensorFault = false;
        t.levelFault = false;
        t.pressureFault = false;
        t.pumpFault = false;
        t.mixerFault = false;
        t.flowFault = false;
        t.alarmHighTemp = false;
        t.alarmLowLevel = false;
        t.alarmHighLevel = false;
        t.alarmOverPressure = false;
        t.pressure = Math.min(t.pressure, 2.5);
        t.levelLow = t.vol >= t.maxVol * LEVEL_LOW_PCT;
        t.levelHigh = t.vol >= t.maxVol * 0.95;
        t.state = t.vol > 0 ? TANK_STATES.HOLDING : TANK_STATES.IDLE;
      };

      clearTank(tankId);
      if (tankId === "CS" && ns.tanks.C1.faultMsg === "ArrÃªt liÃ© CS") clearTank("C1");
      const alarm = makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", `${tankId} : defauts effaces depuis partie simulation`);
      return { ...ns, alarms: [alarm, ...ns.alarms].slice(0, 200) };
    });
  };

  const simulationInjectTankFault = (tankId, faultKey) => {
    setState((prev) => {
      const ns = JSON.parse(JSON.stringify(prev));
      const t = ns.tanks[tankId];
      if (!t) return prev;
      const newAlarms = [];

      const critical = ["sensor", "pump", "pressure"].includes(faultKey);
      if (faultKey === "sensor") {
        t.sensorFault = true;
        t.fault = true;
        t.faultMsg = "Defaut PT100 injecte";
      }
      if (faultKey === "level") {
        t.levelFault = true;
        t.alarmLowLevel = !t.levelLow;
        t.alarmHighLevel = t.levelHigh;
      }
      if (faultKey === "flow") t.flowFault = true;
      if (faultKey === "pump") {
        t.pumpFault = true;
        t.fault = true;
        t.faultMsg = "Defaut pompe injecte";
      }
      if (faultKey === "mixer") t.mixerFault = true;
      if (faultKey === "pressure") {
        t.pressureFault = true;
        t.alarmOverPressure = true;
        t.pressure = 5.0;
        t.fault = true;
        t.faultMsg = "Surpression injectee";
      }
      if (faultKey === "lowLevel") {
        t.vol = Math.min(t.vol, t.maxVol * 0.08);
        t.levelLow = false;
        t.alarmLowLevel = true;
      }
      if (faultKey === "highLevel") {
        t.vol = Math.max(t.vol, t.maxVol * 0.98);
        t.levelHigh = true;
        t.alarmHighLevel = true;
      }

      if (critical) {
        stopTankActuators(t);
        t.state = TANK_STATES.FAULT;
      }

      newAlarms.push(makeAlarm(tankId, critical ? ALARM_TYPES.CRITICAL : ALARM_TYPES.PROCESS, critical ? "CRITIQUE" : "PROCÃ‰DÃ‰", `${tankId} : ${faultKey} injecte depuis partie simulation`));
      if (tankId === "CS" && critical) applyCsC1StopInterlock(ns, newAlarms, `simulation ${faultKey} CS`);
      return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
    });
  };

  const simulationGlobalAction = (action) => {
    setState((prev) => {
      if (action === "reset") {
        const ns = initState();
        ns.alarms = [makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", "Remise a l'etat initial depuis partie simulation")];
        return ns;
      }

      const ns = JSON.parse(JSON.stringify(prev));
      ensurePumpState(ns);
      const newAlarms = [];

      if (action === "nominal") {
        ns.running = true;
        ns.emergency = false;
        ns.mode = SYSTEM_MODES.AUTO;
        ns.heartbeat = { ok: true, pulse: ns.heartbeat?.pulse || false, count: ns.heartbeat?.count || 0, lostAlarmed: false };
        ns.opcua = { ...ns.opcua, connected: true, lastSeen: new Date().toLocaleTimeString("fr-FR"), simulated: true };
        ns.bypassFault = false;
        ns.bypassPos = 1;
        ns.tanks.CS.vol = 850;
        ns.tanks.CS.temp = 75;
        ns.tanks.CS.pressure = 2.5;
        ["C1", "C2", "CS"].forEach((id) => {
          ns.tanks[id].fault = false;
          ns.tanks[id].faultMsg = "";
          ns.tanks[id].sensorFault = false;
          ns.tanks[id].levelFault = false;
          ns.tanks[id].pressureFault = false;
          ns.tanks[id].pumpFault = false;
          ns.tanks[id].mixerFault = false;
          ns.tanks[id].flowFault = false;
          ns.tanks[id].levelLow = ns.tanks[id].vol >= ns.tanks[id].maxVol * LEVEL_LOW_PCT;
          ns.tanks[id].levelHigh = ns.tanks[id].vol >= ns.tanks[id].maxVol * 0.95;
          ns.tanks[id].state = ns.tanks[id].vol > 0 ? TANK_STATES.HOLDING : TANK_STATES.IDLE;
        });
        newAlarms.push(makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", "Scenario nominal charge"));
      }

      if (action === "op1" || action === "op2") {
        const opKey = action === "op1" ? "OP1" : "OP2";
        const seq = (ns.demandSeq || 0) + 1;
        ns.running = true;
        ns.emergency = false;
        ns.mode = SYSTEM_MODES.AUTO;
        ns.heartbeat.ok = true;
        ns.demands[opKey] = {
          state: DEMAND_STATES.PENDING,
          vol: opKey === "OP1" ? 120 : 90,
          temp: opKey === "OP1" ? 75 : 65,
          assignedTo: null,
          route: null,
          seq,
          confirmed: true,
          correctionStarted: false,
          waitReason: "",
          volDelivered: 0,
          tempDelivered: 0,
        };
        ns.operators[opKey] = { ...ns.operators[opKey], state: OPERATOR_STATES.WAITING, available: false, activeSeq: seq, workProgress: 0 };
        ns.demandSeq = seq;
        newAlarms.push(makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", `Scenario ${opKey} injecte depuis partie simulation`));
      }

      if (action === "emergency") {
        ns.pumpResumeOpenings = { ...ns.pumpOpenings };
        ns.emergency = true;
        ns.running = false;
        stopAllActuators(ns, { closePumpCommands: true, clearOverrides: true });
        newAlarms.push(makeAlarm("SIM", ALARM_TYPES.CRITICAL, "CRITIQUE", "Arret urgence injecte depuis partie simulation"));
      }

      if (action === "resume") {
        ns.emergency = false;
        ns.running = true;
        ns.heartbeat.ok = true;
        ns.pumpOpenings = { ...PUMP_DEFAULTS, ...(ns.pumpResumeOpenings || ns.pumpOpenings) };
        ns.pumpResumeOpenings = null;
        newAlarms.push(makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", "Rearmement simule depuis partie simulation"));
      }

      if (action === "modeAuto") ns.mode = SYSTEM_MODES.AUTO;
      if (action === "modeManual") {
        ns.mode = SYSTEM_MODES.MANUAL;
        stopAllActuators(ns);
      }
      if (action === "opcuaOn") ns.opcua = { ...ns.opcua, connected: true, lastSeen: new Date().toLocaleTimeString("fr-FR") };
      if (action === "opcuaOff") ns.opcua = { ...ns.opcua, connected: false };
      if (action === "heartbeatOk") ns.heartbeat = { ...ns.heartbeat, ok: true, lostAlarmed: false };
      if (action === "heartbeatLost") ns.heartbeat = { ...ns.heartbeat, ok: false, lostAlarmed: false };
      if (action === "bypassFault") ns.bypassFault = true;
      if (action === "bypassOk") ns.bypassFault = false;

      if (!newAlarms.length) newAlarms.push(makeAlarm("SIM", ALARM_TYPES.INFO, "INFO", `Action simulation : ${action}`));
      return { ...ns, alarms: [...newAlarms, ...ns.alarms].slice(0, 200) };
    });
  };

  const activeAlarms = state.alarmsEnabled
    ? state.alarms.filter((a) => !a.acked && a.severity === "CRITIQUE").length + (state.opcua?.connected ? 0 : 1)
    : 0;
  const allowedTabs = stationProfile?.tabs || ROLE_TABS[role] || ROLE_TABS[USER_ROLES.ADMIN];
  const navItems = [
    ["synoptic", "Synoptique"],
    ["demands", "Demandes OP"],
    ["hmi", "HMI"],
    ["tanks", "Cuves"],
    ["alarms", `Alarmes${activeAlarms > 0 ? ` (${activeAlarms})` : ""}`],
    ["trends", "Tendances"],
    ["regulation", "RÃ©gulation"],
    ["simulation", "Partie Simulation"],
    ["maintenance", "Maintenance"],
    ["plcsim", "PLCSIM"],
    ["tia", "Variables TIA"],
  ].filter(([key]) => allowedTabs.includes(key));
  const demandStateColor = (s) => {
    if (s === DEMAND_STATES.READY) return "ready";
    if (s === DEMAND_STATES.DONE) return "done";
    if (s === DEMAND_STATES.REJECTED) return "rejected";
    if (s === DEMAND_STATES.TRANSFERRING_CS) return "dist";
    if (s === DEMAND_STATES.DISTRIBUTING) return "dist";
    return "";
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="app">
        {/* NAV */}
        <nav className="nav">
          <div className="nav-logo">â—ˆ JUMEAU NUMÃ‰RIQUE<br /><span style={{ fontSize: "9px", color: "var(--muted)", letterSpacing: "1px" }}>SYSTÃˆME 3 CUVES â€” SIMULATION</span></div>
          <div className="nav-tabs">
            {navItems.map(([key, label]) => (
              <div key={key} className={`nav-tab${tab === key ? " active" : ""}`} onClick={() => { if (key === "maintenance" && role === USER_ROLES.OPERATOR && !maintUnlocked) { setShowPinModal(true); } else setTab(key); }}>
                {label}
              </div>
            ))}
          </div>
          <div className="nav-right">
            {stationProfile ? (
              <span className="station-pill">{stationProfile.label}</span>
            ) : (
              <select className="role-select" value={role} onChange={(e) => setRole(e.target.value)}>
                {Object.values(USER_ROLES).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            )}
            <span className={`status-pill ${syncStatus.linked ? "on" : "warn"}`}>
              SYNC {syncStatus.linked ? "LIE" : "LOCAL"}
            </span>
            <span className={`status-pill ${syncStatus.isLeader ? "on" : "warn"}`}>
              {syncStatus.isLeader ? "PROCESS MAITRE" : `CLIENT ${syncStatus.leaderLabel}`}
            </span>
            <span className={`status-pill ${state.opcua?.connected ? "on" : "estop"}`}>
              OPC UA {state.opcua?.connected ? "LIÃ‰" : "NON LIÃ‰"}
            </span>
            <span className={`status-pill ${state.mode === SYSTEM_MODES.AUTO ? "on" : "off"}`}>
              {state.mode}
            </span>
            <span className={`status-pill ${state.heartbeat.ok ? "on" : "estop"}`}>
              HB {state.heartbeat.ok ? (state.heartbeat.pulse ? "1" : "0") : "PERDU"}
            </span>
            <span className={`status-pill ${state.emergency ? "estop" : state.running ? "on" : "off"}`}>
              {state.emergency ? "URGENCE ACTIVE" : state.running ? "EN MARCHE" : "Ã€ L'ARRÃŠT"}
            </span>
            <button className={`btn-nav ${soundEnabled ? "on" : ""}`} onClick={toggleSound}>
              Son {soundEnabled ? "ON" : "OFF"}
            </button>
            <button className={`btn-nav ${state.alarmsEnabled ? "on" : "danger"}`} onClick={toggleAlarmsEnabled}>
              Alarmes {state.alarmsEnabled ? "ON" : "OFF"}
            </button>
            <button className="btn-start" onClick={toggleRun}>{state.running ? "PAUSE" : "DÃ‰MARRER"}</button>
            {state.emergency ? (
              <button className="btn-nav on" onClick={resetEmergency}>RÃ‰ARMER</button>
            ) : (
              <button className="btn-estop" onClick={triggerEmergency}>ARRÃŠT D'URGENCE</button>
            )}
          </div>
        </nav>

        {/* PIN MODAL */}
        {showPinModal && (
          <div className="login-overlay">
            <div className="login-box">
              <div className="login-title">ðŸ”’ ACCÃˆS MAINTENANCE</div>
              <div style={{ fontSize: "11px", color: "var(--muted)", marginBottom: "16px" }}>Code d'accÃ¨s requis</div>
              <input className="login-input" type="password" placeholder="Code PIN" value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (pinInput === MAINTENANCE_PIN) { setMaintUnlocked(true); setShowPinModal(false); setTab("maintenance"); setPinInput(""); setPinError(""); }
                    else setPinError("Code incorrect");
                  }
                }} />
              {pinError && <div className="login-err">{pinError}</div>}
              <div style={{ display: "flex", gap: "8px" }}>
                <button className="btn-primary" onClick={() => {
                  if (pinInput === MAINTENANCE_PIN) { setMaintUnlocked(true); setShowPinModal(false); setTab("maintenance"); setPinInput(""); setPinError(""); }
                  else setPinError("Code incorrect");
                }}>AccÃ©der</button>
                <button className="btn-maint" onClick={() => { setShowPinModal(false); setPinInput(""); setPinError(""); }}>Annuler</button>
              </div>
              <div style={{ marginTop: "16px", fontSize: "10px", color: "var(--muted)", fontFamily: "var(--mono)" }}>DÃ‰MO : le code est affichÃ© dans le rapport technique</div>
            </div>
          </div>
        )}

        {/* PAGES */}
        <div className="page">

          {/* â”€â”€ SYNOPTIC â”€â”€ */}
          {tab === "synoptic" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>

              {/* â•â• EMERGENCY STOP BAR â•â• */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "10px 20px",
                background: state.emergency ? "rgba(255,61,61,0.12)" : "var(--bg1)",
                border: `2px solid ${state.emergency ? "var(--red)" : "#2a1a1a"}`,
                borderRadius: "4px",
                boxShadow: state.emergency ? "0 0 20px rgba(255,61,61,0.25)" : "none",
                transition: "all 0.2s",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  {/* Physical E-stop button appearance */}
                  <button
                    onClick={triggerEmergency}
                    disabled={state.emergency}
                    style={{
                      width: "72px", height: "72px", borderRadius: "50%",
                      background: state.emergency ? "#7a1a1a" : "var(--red)",
                      border: `4px solid ${state.emergency ? "#4a0a0a" : "#cc0000"}`,
                      boxShadow: state.emergency ? "none" : "0 4px 12px rgba(255,61,61,0.5), inset 0 -3px 6px rgba(0,0,0,0.4)",
                      cursor: state.emergency ? "not-allowed" : "pointer",
                      fontFamily: "var(--mono)",
                      fontSize: "10px", fontWeight: "700", letterSpacing: "0.5px",
                      color: state.emergency ? "#ff6666" : "#fff",
                      lineHeight: "1.3",
                      transition: "all 0.15s",
                      flexShrink: 0,
                    }}
                  >
                    ARRÃŠT<br />URG.
                  </button>
                  <div>
                    <div style={{ fontFamily: "var(--mono)", fontSize: "13px", fontWeight: "700", letterSpacing: "2px", color: state.emergency ? "var(--red)" : "var(--muted)", marginBottom: "4px" }}>
                      {state.emergency ? "âš  URGENCE ACTIVE" : "ARRÃŠT D'URGENCE"}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--muted)" }}>
                      {state.emergency
                        ? "Tous les actionneurs sont arrÃªtÃ©s â€” acquitter avant de redÃ©marrer"
                        : "Appuyer pour arrÃªt immÃ©diat de tous les actionneurs"}
                    </div>
                    {state.emergency && (
                      <div style={{ fontSize: "10px", color: "var(--red)", fontFamily: "var(--mono)", marginTop: "3px", animation: "blink 1s infinite" }}>
                        BUTTON MARCHE %I10.0 = FALSE â€” ARRET D'URGENCE %I10.1 = TRUE
                      </div>
                    )}
                  </div>
                </div>
                {state.emergency && (
                  <button
                    onClick={resetEmergency}
                    style={{
                      padding: "10px 24px", background: "var(--green)", color: "#000",
                      border: "none", borderRadius: "3px", fontFamily: "var(--mono)",
                      fontSize: "12px", fontWeight: "700", letterSpacing: "1px", cursor: "pointer",
                    }}
                  >
                    RÃ‰INITIALISER &amp; DÃ‰MARRER
                  </button>
                )}
              </div>

              <HmiLedPanel
                state={state}
                pendingConfirm={pendingConfirm}
                onConfirm={confirmPendingDemand}
                onCancel={() => setPendingConfirm(null)}
              />

              <PumpControlPanel state={state} onSetPump={setPumpOpening} onTogglePumpOverride={togglePumpOverride} />

              <AlarmLedMatrix state={state} />

              <div className="synoptic-wrap">
                <Synoptic state={state} />
              </div>
              <div className="grid-3">
                <TankCard tank={state.tanks.C1} id="C1" />
                <TankCard tank={state.tanks.C2} id="C2" />
                <TankCard tank={state.tanks.CS} id="CS" />
              </div>
              <div className="row">
                <div className="col">
                  <div className="panel">
                    <div className="panel-header"><span className="panel-title">Bypass VB</span></div>
                    <div className="panel-body" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                      <div className="bypass-info">
                        <span className={`bypass-pos ${state.bypassPos === 1 ? "pos1" : "pos2"}`}>
                          Position {state.bypassPos}
                        </span>
                        <span style={{ color: "var(--text)", fontSize: "12px" }}>
                          {state.bypassPos === 1 ? "C2 â†’ Cuve de stockage CS" : "C2 â†’ Distribution directe OP"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col">
                  <div className="panel">
                    <div className="panel-header"><span className="panel-title">Supervision</span></div>
                    <div className="panel-body">
                      <div className="tank-row"><span className="label">Mode</span><span className="value">{state.mode}</span></div>
                      <div className="tank-row"><span className="label">Heartbeat</span><span className={`value ${state.heartbeat.ok ? "ok" : "err"}`}>{state.heartbeat.ok ? `OK ${state.heartbeat.pulse ? "1" : "0"}` : "PERDU"}</span></div>
                      <div className="tank-row"><span className="label">Demandes FIFO</span><span className="value">{Object.values(state.demands).filter(isDemandActive).length}</span></div>
                      <div className="tank-row"><span className="label">Limites op.</span><span className="value">C1/C2 {C1_OP_MAX}L Â· CS {CS_OP_MAX}L</span></div>
                    </div>
                  </div>
                </div>
                <div className="col">
                  <div className="panel">
                    <div className="panel-header"><span className="panel-title">OpÃ©rateurs</span></div>
                    <div className="panel-body">
                      <div className="tank-row"><span className="label">OP1 â€” vanne</span><span className="value">{state.valveOP1}%</span></div>
                      <div className="tank-row"><span className="label">OP1 â€” pression</span><span className="value">{state.pressureOP1.toFixed(2)} bar</span></div>
                      <div className="tank-row"><span className="label">OP2 â€” vanne</span><span className="value">{state.valveOP2}%</span></div>
                      <div className="tank-row"><span className="label">OP2 â€” pression</span><span className="value">{state.pressureOP2.toFixed(2)} bar</span></div>
                    </div>
                  </div>
                </div>
                <div className="col">
                  <div className="panel">
                    <div className="panel-header"><span className="panel-title">Alarmes actives</span></div>
                    <div className="panel-body">
                      {state.alarms.filter(a => !a.acked).slice(0, 4).map(a => (
                        <div key={a.id} style={{ fontSize: "11px", marginBottom: "4px", color: a.severity === "CRITIQUE" ? "var(--red)" : a.severity === "PROCÃ‰DÃ‰" ? "var(--amber)" : "var(--accent)" }}>
                          â–¸ {a.message}
                        </div>
                      ))}
                      {state.alarms.filter(a => !a.acked).length === 0 && <span style={{ color: "var(--muted)", fontSize: "12px" }}>Aucune alarme active</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* â”€â”€ HMI ROLE PORTAL â”€â”€ */}
          {tab === "hmi" && (
            <HmiPortal
              role={role}
              state={state}
              onSubmitDemandValues={submitDemandValues}
              onSendMaintenanceRequest={sendMaintenanceRequest}
              onReplyTicket={replyHmiTicket}
              onSetAvailability={setOperatorAvailability}
            />
          )}

          {/* â”€â”€ DEMANDS â”€â”€ */}
          {tab === "demands" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <HmiLedPanel
                state={state}
                pendingConfirm={pendingConfirm}
                onConfirm={confirmPendingDemand}
                onCancel={() => setPendingConfirm(null)}
              />
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Simulation travaux opÃ©rateurs</span></div>
                <div className="panel-body">
                  <OperatorHmiPanel
                    state={state}
                    onSetAvailability={setOperatorAvailability}
                    onStartWork={startOperatorWork}
                    onReset={resetOperatorStation}
                  />
                </div>
              </div>
              {demandError && (
                <div style={{ padding: "10px 14px", background: "rgba(255,61,61,0.12)", border: "1px solid rgba(255,61,61,0.35)", borderRadius: "3px", color: "var(--red)", fontSize: "12px", fontFamily: "var(--mono)" }}>
                  {demandError}
                </div>
              )}
              <div className="grid-2">
                {[["OP1", op1Vol, setOp1Vol, op1Temp, setOp1Temp], ["OP2", op2Vol, setOp2Vol, op2Temp, setOp2Temp]].map(([opKey, vol, setVol, temp, setTemp]) => {
                  const d = state.demands[opKey];
                  const isActive = isDemandActive(d);
                  const operatorReady = operatorCanReceive(state, opKey);
                  const canSubmit = state.running && state.mode === SYSTEM_MODES.AUTO && state.heartbeat.ok && operatorReady && !isActive;
                  const flowKey = opKey === "OP1" ? "flowSetOP1" : "flowSetOP2";
                  const flowVal = state[flowKey];
                  const flowLmin = (FILL_RATE * 60 * flowVal / 100).toFixed(1);
                  const isDistributing = d.state === DEMAND_STATES.DISTRIBUTING;
                  return (
                    <div key={opKey} className="op-panel">
                      <div className="op-title">{opKey} â€” OPÃ‰RATEUR {opKey === "OP1" ? "1" : "2"}</div>
                      <div className="form-row">
                        <span className="form-label">Volume demandÃ© (L)</span>
                        <input className="form-input" type="number" min="10" max={CS_OP_MAX} value={vol}
                          onChange={(e) => setVol(e.target.value)}
                          disabled={isActive} />
                        <span style={{ fontSize: "11px", color: "var(--muted)" }}>max {CS_OP_MAX}L (lot prep. {C1_OP_MAX}L)</span>
                      </div>
                      <div className="form-row">
                        <span className="form-label">Consigne TÂ° (Â°C)</span>
                        <input className="form-input" type="number" min={TEMP_MIN} max={TEMP_MAX} value={temp}
                          onChange={(e) => setTemp(e.target.value)}
                          disabled={isActive} />
                        <span style={{ fontSize: "11px", color: "var(--muted)" }}>60â€“90Â°C</span>
                      </div>

                      {/* â”€â”€ FLOW SPEED CONTROL â”€â”€ */}
                      <div style={{ background: "var(--bg0)", border: "1px solid var(--border)", borderRadius: "3px", padding: "10px 12px", marginBottom: "10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                          <span style={{ fontSize: "11px", color: "var(--muted)", letterSpacing: "1px" }}>DÃ‰BIT DISTRIBUTION â€” OUVERTURE VANNE {opKey}</span>
                          <span style={{ fontFamily: "var(--mono)", fontSize: "13px", color: isDistributing ? "var(--amber)" : "var(--accent)" }}>
                            {flowVal}% â€” {flowLmin} L/min
                          </span>
                        </div>
                        <input
                          type="range" min="0" max="100" step="5" value={flowVal}
                          style={{ width: "100%", accentColor: isDistributing ? "#ffab00" : "#00c8ff" }}
                          onChange={(e) => setPumpOpening(opKey, parseInt(e.target.value))}
                        />
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "var(--muted)", marginTop: "3px" }}>
                          <span>0% â€” fermÃ©</span>
                          <span>60% â€” nominal (24 L/min)</span>
                          <span>100% â€” max (40 L/min)</span>
                        </div>
                        {isDistributing && (
                          <div style={{ marginTop: "6px", fontSize: "11px", color: "var(--amber)", fontFamily: "var(--mono)" }}>
                            â–¶ Distribution en cours â€” rÃ©glage actif en temps rÃ©el
                          </div>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <button className="btn-primary" onClick={() => submitDemand(opKey)} disabled={!canSubmit}>
                          Valider la demande
                        </button>
                        {isActive && <button className="btn-maint" onClick={() => cancelDemand(opKey)}>Annuler</button>}
                        {!state.running && <span style={{ fontSize: "11px", color: "var(--amber)", fontFamily: "var(--mono)" }}>âš  DÃ©marrer le systÃ¨me</span>}
                        {state.running && state.mode !== SYSTEM_MODES.AUTO && <span style={{ fontSize: "11px", color: "var(--amber)", fontFamily: "var(--mono)" }}>Mode manuel actif</span>}
                        {state.running && !state.heartbeat.ok && <span style={{ fontSize: "11px", color: "var(--red)", fontFamily: "var(--mono)" }}>Heartbeat perdu</span>}
                        {state.running && state.heartbeat.ok && !operatorReady && !isActive && <span style={{ fontSize: "11px", color: "var(--amber)", fontFamily: "var(--mono)" }}>Poste OP non disponible</span>}
                      </div>
                      <div className="demand-state">
                        <div className="ds-label">Ã‰TAT DE LA DEMANDE</div>
                        <div className={`ds-value ${demandStateColor(d.state)}`}>{d.state}</div>
                        {d.assignedTo && (
                          <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>
                            Source :{" "}
                            {d.assignedTo === "CS"
                              ? <span style={{ fontFamily: "var(--mono)", color: "var(--green)", background: "rgba(0,230,118,0.12)", padding: "1px 6px", borderRadius: "2px" }}>CS â€” stockage/distribution</span>
                              : <span style={{ fontFamily: "var(--mono)", color: "var(--accent)" }}>{d.assignedTo}</span>
                            }
                          </div>
                        )}
                        {d.seq > 0 && (
                          <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>
                            FIFO : <span style={{ fontFamily: "var(--mono)", color: "var(--amber)" }}>#{d.seq}</span>
                            {d.route && <span> â€” Route : <span style={{ fontFamily: "var(--mono)", color: "var(--accent)" }}>{d.route === "OP" ? "C2 bypass OP" : "CS"}</span></span>}
                            {d.confirmed && <span style={{ color: "var(--green)" }}> â€” confirmÃ© HMI</span>}
                          </div>
                        )}
                        {d.waitReason && (
                          <div style={{ fontSize: "11px", color: "var(--amber)", marginTop: "4px", fontFamily: "var(--mono)" }}>
                            {d.waitReason}
                          </div>
                        )}
                        {d.vol > 0 && (
                          <>
                            <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>
                              Volume : <span style={{ fontFamily: "var(--mono)", color: "var(--text)" }}>{d.vol}L</span> Ã  <span style={{ fontFamily: "var(--mono)", color: "var(--text)" }}>{d.temp}Â°C</span>
                            </div>
                            {d.volDelivered > 0 && (
                              <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
                                Fourni : <span style={{ fontFamily: "var(--mono)", color: "var(--green)" }}>{d.volDelivered.toFixed(1)}L</span>
                                {d.tempDelivered > 0 && <span> @ <span style={{ fontFamily: "var(--mono)", color: "var(--amber)" }}>{d.tempDelivered.toFixed(1)}Â°C</span></span>}
                              </div>
                            )}
                            {isDistributing && (
                              <div style={{ marginTop: "6px" }}>
                                <div style={{ background: "var(--bg0)", borderRadius: "2px", height: "6px", overflow: "hidden" }}>
                                  <div style={{ height: "100%", width: `${(d.volDelivered / d.vol) * 100}%`, background: "var(--green)", transition: "width 0.5s" }} />
                                </div>
                                <div style={{ fontSize: "10px", color: "var(--muted)", marginTop: "2px" }}>{((d.volDelivered / d.vol) * 100).toFixed(0)}% distribuÃ©</div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Queue overview */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">File FIFO des demandes</span></div>
                <div className="panel-body">
                  {Object.entries(state.demands).filter(([, d]) => isDemandActive(d)).length === 0 ? (
                    <div style={{ color: "var(--muted)", fontSize: "12px" }}>Aucune demande active</div>
                  ) : (
                    <div style={{ display: "grid", gap: "8px" }}>
                      {Object.entries(state.demands)
                        .filter(([, d]) => isDemandActive(d))
                        .sort(([, a], [, b]) => a.seq - b.seq)
                        .map(([op, d]) => (
                          <div key={op} style={{ display: "grid", gridTemplateColumns: "70px 1fr 120px", gap: "10px", alignItems: "center", background: "var(--bg0)", border: "1px solid var(--border)", borderRadius: "3px", padding: "8px 10px", fontSize: "12px" }}>
                            <span style={{ fontFamily: "var(--mono)", color: "var(--amber)" }}>#{d.seq} {op}</span>
                            <span>{d.vol}L Ã  {d.temp}Â°C â€” {d.state}</span>
                            <span style={{ fontFamily: "var(--mono)", color: d.route === "OP" ? "var(--green)" : "var(--accent)" }}>{d.route || "en attente"}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="panel">
                <div className="panel-header"><span className="panel-title">Ã‰tat global des cuves de prÃ©paration</span></div>
                <div className="panel-body">
                  <div className="grid-2">
                    {["C1", "C2"].map((tid) => {
                      const t = state.tanks[tid];
                      const assigned = Object.entries(state.demands).find(([, d]) => d.assignedTo === tid && d.state !== DEMAND_STATES.DONE && d.state !== DEMAND_STATES.NONE);
                      return (
                        <div key={tid} style={{ background: "var(--bg0)", padding: "10px 14px", borderRadius: "3px", border: `1px solid ${t.fault ? "var(--red)" : "var(--border)"}` }}>
                          <div style={{ fontFamily: "var(--mono)", color: "var(--accent)", marginBottom: "6px" }}>{tid}</div>
                          <div style={{ fontSize: "12px", marginBottom: "3px" }}>Ã‰tat : <span style={{ color: t.fault ? "var(--red)" : "var(--green)" }}>{t.state}</span></div>
                          {assigned ? (
                            <div style={{ fontSize: "12px" }}>Traite : <span style={{ fontFamily: "var(--mono)", color: "var(--amber)" }}>{assigned[0]} â€” {assigned[1].vol}L@{assigned[1].temp}Â°C</span></div>
                          ) : (
                            <div style={{ fontSize: "12px", color: "var(--muted)" }}>Libre</div>
                          )}
                          <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px" }}>
                            {t.vol.toFixed(0)}L / {t.maxVol}L â€” {t.temp.toFixed(1)}Â°C
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {Object.entries(state.demands).some(([, d]) => d.state === DEMAND_STATES.PENDING) && (
                    <div style={{ marginTop: "10px", padding: "8px 12px", background: "rgba(255,171,0,0.08)", border: "1px solid rgba(255,171,0,0.3)", borderRadius: "3px", fontSize: "12px", color: "var(--amber)" }}>
                      â³ Une demande est en attente â€” les deux cuves de prÃ©paration sont occupÃ©es
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* â”€â”€ TANKS DETAIL â”€â”€ */}
          {tab === "tanks" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="grid-3">
                {["C1", "C2", "CS"].map((tid) => {
                  const t = state.tanks[tid];
                  const pct = (t.vol / t.maxVol) * 100;
                  const err = (t.temp - t.setpoint);
                  const levelLowMsg = t.levelLow ? `${tid} : niveau minimum atteint â€” mÃ©langeur autorisÃ©` : `${tid} : niveau insuffisant â€” chauffage interdit`;
                  const levelHighMsg = t.levelHigh ? `${tid} : niveau haut atteint â€” fermeture vanne d'entrÃ©e` : `${tid} : niveau normal`;
                  return (
                    <div key={tid} className={`panel${t.fault ? " tank-card fault" : ""}`}>
                      <div className="panel-header">
                        <span className="panel-title">{tid} â€” {t.maxVol}L</span>
                        <span className={`indicator ${t.fault ? "err" : t.state === TANK_STATES.READY ? "on" : "off"}`}>{t.state}</span>
                      </div>
                      <div className="panel-body">
                        <div style={{ marginBottom: "10px" }}>
                          <div style={{ fontSize: "11px", color: "var(--muted)", marginBottom: "4px" }}>NIVEAU</div>
                          <div className="tank-level-bar-wrap" style={{ height: "12px", marginBottom: "4px" }}>
                            <div className="tank-level-bar" style={{ width: `${pct}%`, background: pct > 90 ? "var(--amber)" : pct > 15 ? "var(--accent)" : "var(--red)" }} />
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px" }}>
                            <span style={{ fontFamily: "var(--mono)" }}>{t.vol.toFixed(1)} L</span>
                            <span style={{ fontFamily: "var(--mono)", color: "var(--muted)" }}>{pct.toFixed(1)}%</span>
                          </div>
                        </div>
                        <div className="tank-row"><span className="label">TempÃ©rature mesurÃ©e</span><span className="value">{t.temp.toFixed(2)} Â°C</span></div>
                        <div className="tank-row"><span className="label">CapacitÃ© opÃ©rationnelle</span><span className="value">{t.opMaxVol} L</span></div>
                        <div className="tank-row"><span className="label">Consigne</span><span className="value">{t.setpoint} Â°C</span></div>
                        <div className="tank-row"><span className="label">Erreur TÂ°</span><span className={`value ${Math.abs(err) <= 2 ? "ok" : "err"}`}>{err > 0 ? "+" : ""}{err.toFixed(2)} Â°C</span></div>
                        <div className="tank-row"><span className="label">ConformitÃ© TÂ°</span><span className={`value ${Math.abs(err) <= 2 ? "ok" : "err"}`}>{Math.abs(err) <= 2 ? "âœ“ CONFORME" : "âœ— HORS TOLÃ‰RANCE"}</span></div>
                        <div className="tank-row"><span className="label">Pression</span><span className="value">{t.pressure.toFixed(3)} bar</span></div>
                        <div className="tank-row"><span className="label">RÃ©sistance</span><span className={`value ${t.heaterOn ? "hot" : ""}`}>{t.heaterOn ? `ON â€” ${t.heaterPower}%` : "OFF â€” 0%"}</span></div>
                        <div className="tank-row"><span className="label">MÃ©langeur</span><span className={`value ${t.mixerOn ? "ok" : ""}`}>{t.mixerOn ? "EN MARCHE" : "ARRÃŠTÃ‰"}</span></div>
                        <div className="tank-row"><span className="label">Vanne entrÃ©e</span><span className="value">{t.valveIn}%</span></div>
                        <div className="tank-row"><span className="label">Vanne sortie</span><span className="value">{t.valveOut}%</span></div>
                        <div className="tank-row"><span className="label">DÃ©bit entrant</span><span className="value">{t.flowIn.toFixed(1)} L/min</span></div>
                        <div className="tank-row"><span className="label">DÃ©bit sortant</span><span className="value">{t.flowOut.toFixed(1)} L/min</span></div>
                        <div className="tank-row"><span className="label">CumulÃ© entrant</span><span className="value">{t.cumulIn.toFixed(1)} L</span></div>
                        <div className="tank-row"><span className="label">CumulÃ© sortant</span><span className="value">{t.cumulOut.toFixed(1)} L</span></div>
                        <div style={{ marginTop: "10px", padding: "8px", background: "var(--bg0)", borderRadius: "2px", fontSize: "11px" }}>
                          <div style={{ color: t.levelLow ? "var(--green)" : "var(--red)", marginBottom: "3px" }}>â–¸ {levelLowMsg}</div>
                          <div style={{ color: t.levelHigh ? "var(--amber)" : "var(--muted)" }}>â–¸ {levelHighMsg}</div>
                          {t.fault && <div style={{ color: "var(--red)", marginTop: "3px" }}>âš  DÃ‰FAUT : {t.faultMsg}</div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* â”€â”€ ALARMS â”€â”€ */}
          {tab === "alarms" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <AlarmLedMatrix state={state} />
              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Commande alarmes</span>
                  <span className={`hmi-mode ${state.alarmsEnabled ? "auto" : "manual"}`}>
                    {state.alarmsEnabled ? "Signalisation ON" : "Signalisation OFF"}
                  </span>
                </div>
                <div className="panel-body" style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                  <button className={`btn-maint${state.alarmsEnabled ? " btn-primary" : " danger"}`} onClick={toggleAlarmsEnabled}>
                    Alarmes {state.alarmsEnabled ? "ON" : "OFF"}
                  </button>
                  <button className="btn-maint danger" onClick={() => maintSetTankFault("C1", "pumpFault", "Alarme pompe C1", true)}>Activer alarme C1</button>
                  <button className="btn-maint danger" onClick={() => maintSetTankFault("C2", "flowFault", "Alarme dÃ©bit C2")}>Activer alarme C2</button>
                  <button className="btn-maint danger" onClick={() => maintSetTankFault("CS", "pressureFault", "Alarme pression CS", true)}>Activer alarme CS</button>
                  <button className="btn-maint" onClick={() => { maintClearFault("C1"); maintClearFault("C2"); maintClearFault("CS"); }}>Effacer alarmes cuves</button>
                  <button className={`btn-maint${state.bypassFault ? " danger" : ""}`} onClick={toggleBypassFault}>
                    {state.bypassFault ? "Effacer bypass" : "Activer bypass"}
                  </button>
                  <button className={`btn-maint${state.heartbeat.ok ? "" : " danger"}`} onClick={toggleHeartbeatFault}>
                    {state.heartbeat.ok ? "Activer HB perdu" : "Effacer HB perdu"}
                  </button>
                  <button className={`btn-maint${state.opcua?.connected ? "" : " danger"}`} onClick={toggleOpcUaLink}>
                    {state.opcua?.connected ? "Couper OPC UA" : "Lier OPC UA"}
                  </button>
                </div>
              </div>
              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Journal d'alarmes et Ã©vÃ©nements</span>
                  <button className="btn-maint" onClick={ackAllAlarms}>Acquitter tout</button>
                </div>
                <div className="panel-body" style={{ padding: 0 }}>
                  <div className="alarm-list">
                    {state.alarms.length === 0 && (
                      <div style={{ padding: "20px", color: "var(--muted)", fontSize: "13px" }}>Aucun Ã©vÃ©nement enregistrÃ©</div>
                    )}
                    {state.alarms.map((a) => (
                      <div key={a.id} className={`alarm-row${a.acked ? " acked" : ""}`}>
                        <span className="alarm-time">{a.time}</span>
                        <span className="alarm-equip">{a.equipment}</span>
                        <span className={`alarm-badge ${a.severity}`}>{a.severity}</span>
                        <span className="alarm-msg">{a.message}</span>
                        {!a.acked && <button className="alarm-ack-btn" onClick={() => ackAlarm(a.id)}>ACQ</button>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* â”€â”€ TRENDS â”€â”€ */}
          {tab === "trends" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="panel">
                <div className="panel-header"><span className="panel-title">TempÃ©ratures (Â°C)</span></div>
                <div className="panel-body">
                  <div className="trend-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={state.trendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f3050" />
                        <XAxis dataKey="t" stroke="#4a6080" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#4a6080" tick={{ fontSize: 10 }} domain={[0, 100]} />
                        <Tooltip contentStyle={{ background: "#0f1520", border: "1px solid #1f3050", color: "#c8d8e8", fontSize: "11px" }} />
                        <Legend wrapperStyle={{ fontSize: "11px" }} />
                        <Line type="monotone" dataKey="tempC1" name="C1 Temp" stroke="#00c8ff" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="tempC2" name="C2 Temp" stroke="#00e676" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="tempCS" name="CS Temp" stroke="#ffab00" dot={false} strokeWidth={2} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Niveaux (%)</span></div>
                <div className="panel-body">
                  <div className="trend-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={state.trendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f3050" />
                        <XAxis dataKey="t" stroke="#4a6080" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#4a6080" tick={{ fontSize: 10 }} domain={[0, 100]} />
                        <Tooltip contentStyle={{ background: "#0f1520", border: "1px solid #1f3050", color: "#c8d8e8", fontSize: "11px" }} />
                        <Legend wrapperStyle={{ fontSize: "11px" }} />
                        <Line type="monotone" dataKey="levelC1" name="C1 Niveau%" stroke="#00c8ff" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="levelC2" name="C2 Niveau%" stroke="#00e676" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="levelCS" name="CS Niveau%" stroke="#ffab00" dot={false} strokeWidth={2} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Puissance rÃ©sistances (%)</span></div>
                <div className="panel-body">
                  <div className="trend-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={state.trendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f3050" />
                        <XAxis dataKey="t" stroke="#4a6080" tick={{ fontSize: 10 }} />
                        <YAxis stroke="#4a6080" tick={{ fontSize: 10 }} domain={[0, 110]} />
                        <Tooltip contentStyle={{ background: "#0f1520", border: "1px solid #1f3050", color: "#c8d8e8", fontSize: "11px" }} />
                        <Legend wrapperStyle={{ fontSize: "11px" }} />
                        <Line type="monotone" dataKey="powerC1" name="H-C1 %" stroke="#ff6b6b" dot={false} strokeWidth={2} isAnimationActive={false} />
                        <Line type="monotone" dataKey="powerC2" name="H-C2 %" stroke="#ffd93d" dot={false} strokeWidth={2} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PARTIE SIMULATION */}
          {tab === "simulation" && (
            <SimulationPanel
              state={state}
              onScenario={simulationGlobalAction}
              onSetTankInput={simulationSetTankInput}
              onInjectTankFault={simulationInjectTankFault}
              onClearTankFault={simulationClearTankFault}
              onGlobalAction={simulationGlobalAction}
              onSetPumpValue={setPumpOpening}
            />
          )}

          {/* â”€â”€ REGULATION OPTIMIZATION â”€â”€ */}
          {tab === "regulation" && (
            <RegulationOptimizerPanel state={state} onApplyPid={applyPidGains} />
          )}

          {/* â”€â”€ MAINTENANCE â”€â”€ */}
          {tab === "maintenance" && maintUnlocked && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                <div style={{ fontFamily: "var(--mono)", color: "var(--amber)", fontSize: "12px", letterSpacing: "1px" }}>
                  ðŸ”“ MODE MAINTENANCE â€” AccÃ¨s technicien
                </div>
                <button className="btn-maint danger" onClick={() => { setMaintUnlocked(false); setTab("synoptic"); }}>Verrouiller</button>
              </div>

              <div className="panel">
                <div className="panel-header"><span className="panel-title">Mode de conduite et supervision</span></div>
                <div className="panel-body" style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                  <button className={`btn-maint${state.mode === SYSTEM_MODES.AUTO ? " btn-primary" : ""}`} onClick={() => setSystemMode(SYSTEM_MODES.AUTO)}>
                    Mode automatique
                  </button>
                  <button className={`btn-maint${state.mode === SYSTEM_MODES.MANUAL ? " btn-primary" : ""}`} onClick={() => setSystemMode(SYSTEM_MODES.MANUAL)}>
                    Mode manuel sÃ©curisÃ©
                  </button>
                  <button className={`btn-maint${state.heartbeat.ok ? "" : " danger"}`} onClick={toggleHeartbeatFault}>
                    {state.heartbeat.ok ? "Simuler perte heartbeat" : "RÃ©tablir heartbeat"}
                  </button>
                  <button className={`btn-maint${state.opcua?.connected ? "" : " danger"}`} onClick={toggleOpcUaLink}>
                    {state.opcua?.connected ? "OPC UA liÃ© â€” couper" : "OPC UA non liÃ© â€” simuler liaison"}
                  </button>
                  <span style={{ fontSize: "12px", color: state.heartbeat.ok ? "var(--green)" : "var(--red)", fontFamily: "var(--mono)" }}>
                    HB {state.heartbeat.ok ? `${state.heartbeat.count} / ${state.heartbeat.pulse ? "1" : "0"}` : "PERDU"}
                  </span>
                  <span style={{ fontSize: "12px", color: state.opcua?.connected ? "var(--green)" : "var(--red)", fontFamily: "var(--mono)" }}>
                    OPC UA {state.opcua?.connected ? `OK ${state.opcua.lastSeen || "â€”"}` : "NON LIÃ‰"}
                  </span>
                </div>
              </div>

              {/* Consignes */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Consignes de tempÃ©rature</span></div>
                <div className="panel-body">
                  <div className="maint-grid">
                    {["C1", "C2", "CS"].map((tid) => (
                      <div key={tid} className="maint-item">
                        <div className="maint-item-label">Consigne {tid} (Â°C) â€” actuel : {state.tanks[tid].setpoint}Â°C</div>
                        <input type="range" min="60" max="90" value={state.tanks[tid].setpoint}
                          onChange={(e) => maintSetpoint(tid, e.target.value)} />
                        <div style={{ fontFamily: "var(--mono)", fontSize: "13px", color: "var(--accent)", marginTop: "4px" }}>{state.tanks[tid].setpoint} Â°C</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <PumpControlPanel state={state} onSetPump={setPumpOpening} onTogglePumpOverride={togglePumpOverride} />

              {/* Bypass */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Commande bypass</span></div>
                <div className="panel-body" style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <button className={`btn-maint${state.bypassPos === 1 ? " btn-primary" : ""}`} onClick={() => setBypass(1)}>
                    Position 1 â€” C2 â†’ CS
                  </button>
                  <button className={`btn-maint${state.bypassPos === 2 ? " btn-primary" : ""}`} onClick={() => setBypass(2)}>
                    Position 2 â€” C2 â†’ Distribution
                  </button>
                  <button className={`btn-maint${state.bypassFault ? " danger" : ""}`} onClick={toggleBypassFault}>
                    {state.bypassFault ? "Effacer dÃ©faut bypass" : "Simuler dÃ©faut bypass"}
                  </button>
                  <button className="btn-maint btn-primary" onClick={() => activateManualBypass("OP1")}>
                    Test bypass C2 â†’ OP1
                  </button>
                  <button className="btn-maint btn-primary" onClick={() => activateManualBypass("OP2")}>
                    Test bypass C2 â†’ OP2
                  </button>
                </div>
              </div>

              {/* Faults */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Simulation de dÃ©fauts</span></div>
                <div className="panel-body">
                  <div className="maint-grid">
                    {["C1", "C2", "CS"].map((tid) => (
                      <div key={tid} className="maint-item">
                        <div className="maint-item-label">Cuve {tid}</div>
                        <button className="btn-maint danger" onClick={() => maintForceFault(tid)}>DÃ©faut PT100</button>
                        <br />
                        <button className="btn-maint danger" onClick={() => maintSetTankFault(tid, "levelFault", "DÃ©faut niveau analogique")}>DÃ©faut niveau</button>
                        <br />
                        <button className="btn-maint danger" onClick={() => maintSetTankFault(tid, "flowFault", "DÃ©faut dÃ©bitmÃ¨tre")}>DÃ©faut dÃ©bitmÃ¨tre</button>
                        <br />
                        <button className="btn-maint danger" onClick={() => maintSetTankFault(tid, "pumpFault", "DÃ©faut pompe", true)}>DÃ©faut pompe</button>
                        <br />
                        <button className="btn-maint danger" onClick={() => maintSetTankFault(tid, "mixerFault", "DÃ©faut mÃ©langeur")}>DÃ©faut mÃ©langeur</button>
                        <br />
                        <button className="btn-maint danger" onClick={() => {
                          maintSetTankFault(tid, "pressureFault", "DÃ©faut pression / surpression", true);
                          maintSimPressure(tid);
                        }}>Surpression</button>
                        <br />
                        <button className="btn-maint" onClick={() => maintClearFault(tid)}>Effacer dÃ©faut</button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manual valve control */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Commande manuelle vannes</span></div>
                <div className="panel-body">
                  <div className="maint-grid">
                    {["C1", "C2", "CS"].map((tid) => (
                      <div key={tid} className="maint-item">
                        <div className="maint-item-label">Vanne entrÃ©e {tid} â€” {state.tanks[tid].valveIn}%</div>
                        <input type="range" min="0" max="100" value={state.tanks[tid].valveIn}
                          onChange={(e) => maintSetValve(tid, "valveIn", e.target.value)} />
                        <div className="maint-item-label" style={{ marginTop: "8px" }}>Vanne sortie {tid} â€” {state.tanks[tid].valveOut}%</div>
                        <input type="range" min="0" max="100" value={state.tanks[tid].valveOut}
                          onChange={(e) => maintSetValve(tid, "valveOut", e.target.value)} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Emergency */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">ArrÃªt d'urgence</span></div>
                <div className="panel-body">
                  <button className="btn-estop" onClick={triggerEmergency} style={{ fontSize: "14px", padding: "10px 24px" }}>
                    âš  DÃ‰CLENCHER ARRÃŠT D'URGENCE
                  </button>
                  {state.emergency && (
                    <button className="btn-start" onClick={resetEmergency} style={{ fontSize: "14px", padding: "10px 24px", marginLeft: "10px" }}>
                      RÃ‰ARMER &amp; REPRENDRE
                    </button>
                  )}
                  <div style={{ marginTop: "8px", fontSize: "11px", color: "var(--muted)" }}>
                    ArrÃªt immÃ©diat de tous les actionneurs. RÃ©armer pour restaurer les consignes pompe et reprendre le cycle.
                  </div>
                </div>
              </div>

              {/* Alarm ACK */}
              <div className="panel">
                <div className="panel-header"><span className="panel-title">Acquittement alarmes</span></div>
                <div className="panel-body">
                  <button className="btn-maint" onClick={ackAllAlarms}>Acquitter toutes les alarmes</button>
                  <span style={{ marginLeft: "12px", fontSize: "12px", color: "var(--muted)" }}>
                    {state.alarms.filter(a => !a.acked).length} alarme(s) non acquittÃ©e(s)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* â”€â”€ PLCSIM WINDOW â”€â”€ */}
          {tab === "plcsim" && (
            <PlcSimPanel state={state} filter={plcFilter} onFilterChange={setPlcFilter} />
          )}

          {/* â”€â”€ TIA VARIABLES â”€â”€ */}
          {tab === "tia" && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Variables TIA Portal â€” {TIA_VARS.length} variables</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  {["ALL", "C1", "C2", "CS", "OP", "GEN"].map((f) => (
                    <button key={f} className={`btn-maint${tiaFilter === f ? " btn-primary" : ""}`} onClick={() => setTiaFilter(f)}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel-body" style={{ padding: 0 }}>
                <div className="scrollable-table">
                  <table className="tia-table">
                    <thead>
                      <tr>
                        <th>Nom variable</th>
                        <th>Type</th>
                        <th>Adresse</th>
                        <th>RÃ´le</th>
                        <th>Valeur simulÃ©e</th>
                        <th>CatÃ©gorie</th>
                      </tr>
                    </thead>
                    <tbody>
                      {TIA_VARS.filter(v => tiaFilter === "ALL" || v.cat === tiaFilter).map((v) => {
                        let simVal = "â€”";
                        const t = v.cat === "C1" ? state.tanks.C1 : v.cat === "C2" ? state.tanks.C2 : v.cat === "CS" ? state.tanks.CS : null;
                        if (t) {
                          if (v.name.startsWith("PT100")) simVal = t.temp.toFixed(1);
                          else if (v.name.startsWith("TEMP")) simVal = t.temp.toFixed(2);
                          else if (v.name.startsWith("NIVEAU")) simVal = t.vol.toFixed(1);
                          else if (v.name.startsWith("PRE") && v.name.includes("C")) simVal = t.pressure.toFixed(3);
                          else if (v.name.startsWith("LL-")) simVal = t.levelLow ? "TRUE" : "FALSE";
                          else if (v.name.startsWith("HL-")) simVal = t.levelHigh ? "TRUE" : "FALSE";
                          else if (v.name.startsWith("MC") || v.name === "MCS") simVal = t.mixerOn ? "TRUE" : "FALSE";
                          else if (v.name.startsWith("H-")) simVal = t.heaterOn ? t.heaterPower.toString() : "0";
                          else if (v.name === "P303-CMD") simVal = (state.csCorrection?.active ? state.csCorrection.valve : (state.pumpOpenings?.CS_SOURCE ?? PUMP_DEFAULTS.CS_SOURCE)).toString();
                          else if (v.name.startsWith("P101") || v.name.startsWith("P201") || v.name.startsWith("P301")) simVal = t.valveIn.toString();
                          else if (v.name.startsWith("P102") || v.name.startsWith("P202") || v.name.startsWith("P302")) simVal = t.valveOut.toString();
                        }
                        if (v.name === "VB") simVal = state.bypassPos.toString();
                        if (v.name === "PO1-CMD") simVal = state.valveOP1.toString();
                        if (v.name === "PO2-CMD") simVal = state.valveOP2.toString();
                        if (v.name === "PRE O1") simVal = state.pressureOP1.toFixed(3);
                        if (v.name === "PRE O2") simVal = state.pressureOP2.toFixed(3);
                        if (v.name === "BUTTON MARCHE") simVal = state.running ? "TRUE" : "FALSE";
                        if (v.name === "ARRET D'URGENCE") simVal = state.emergency ? "TRUE" : "FALSE";
                        if (v.name === "MODE_AUTO") simVal = state.mode === SYSTEM_MODES.AUTO ? "TRUE" : "FALSE";
                        if (v.name === "MODE_MANUEL") simVal = state.mode === SYSTEM_MODES.MANUAL ? "TRUE" : "FALSE";
                        if (v.name === "HEARTBEAT_IHM") simVal = state.heartbeat.ok && state.heartbeat.pulse ? "TRUE" : "FALSE";
                        if (v.name === "DEFAUT_HEARTBEAT") simVal = state.heartbeat.ok ? "FALSE" : "TRUE";
                        if (v.name === "OPCUA_LINK") simVal = state.opcua?.connected ? "TRUE" : "FALSE";
                        if (v.name === "DEFAUT_OPCUA") simVal = state.opcua?.connected ? "FALSE" : "TRUE";
                        if (v.name === "CONSIGNE") simVal = "75.0";
                        if (v.name === "Clock_1Hz") simVal = (Math.floor(Date.now() / 1000) % 2 === 0) ? "TRUE" : "FALSE";

                        return (
                          <tr key={v.name}>
                            <td style={{ fontFamily: "var(--mono)", color: "var(--accent)" }}>{v.name}</td>
                            <td style={{ color: "var(--muted)" }}>{v.type}</td>
                            <td style={{ fontFamily: "var(--mono)", fontSize: "11px" }}>{v.addr}</td>
                            <td style={{ color: "var(--text)" }}>{v.role}</td>
                            <td style={{ fontFamily: "var(--mono)", color: simVal === "TRUE" ? "var(--green)" : simVal === "FALSE" ? "var(--red)" : "var(--amber)" }}>{simVal}</td>
                            <td><span className={`tia-cat ${v.cat}`}>{v.cat}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}

