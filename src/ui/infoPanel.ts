import type { ConflictRelation, Observation } from "../engram/types";

interface InfoPanelDeps {
  observations: Observation[];
  conflicts: ConflictRelation[];
  onJumpTo: (id: string) => void;
}

export class InfoPanel {
  private readonly root: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly metaEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private deps: InfoPanelDeps;

  constructor(deps: InfoPanelDeps) {
    this.deps = deps;
    this.root = req("info-panel");
    this.titleEl = req("info-title");
    this.metaEl = req("info-meta");
    this.bodyEl = req("info-body");
    this.closeBtn = req("info-close") as HTMLButtonElement;
    this.closeBtn.addEventListener("click", () => this.hide());
  }

  setData(deps: InfoPanelDeps): void {
    this.deps = deps;
  }

  show(observation: Observation): void {
    this.titleEl.textContent = observation.title;
    const ts = formatTimestamp(observation.created_at);
    this.metaEl.textContent = `${observation.topic}${ts ? ` · ${ts}` : ""}${
      observation.session_id ? ` · session ${observation.session_id.slice(0, 8)}` : ""
    }`;
    this.bodyEl.innerHTML = "";
    this.bodyEl.appendChild(this.renderMeta(observation));
    if (observation.content) {
      const content = document.createElement("div");
      content.className = "content";
      content.textContent = observation.content;
      this.bodyEl.appendChild(content);
    }
    const conflictBlock = this.renderConflicts(observation);
    if (conflictBlock) this.bodyEl.appendChild(conflictBlock);
    this.root.classList.remove("hidden");
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  private renderMeta(obs: Observation): HTMLElement {
    const dl = document.createElement("dl");
    const rows: [string, string | undefined][] = [
      ["what", obs.what],
      ["why", obs.why],
      ["where", obs.where],
      ["learned", obs.learned],
    ];
    let pushed = 0;
    for (const [label, value] of rows) {
      if (!value) continue;
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      dl.appendChild(dt);
      dl.appendChild(dd);
      pushed++;
    }
    if (pushed === 0) {
      const note = document.createElement("p");
      note.className = "muted";
      note.style.fontSize = "11px";
      note.style.margin = "0";
      note.textContent = "no what/why/where/learned metadata";
      const wrap = document.createElement("div");
      wrap.appendChild(note);
      return wrap;
    }
    return dl;
  }

  private renderConflicts(obs: Observation): HTMLElement | null {
    const peers = this.deps.conflicts
      .map((c) => {
        if (c.observation_a === obs.id) return c.observation_b;
        if (c.observation_b === obs.id) return c.observation_a;
        return null;
      })
      .filter((id): id is string => id !== null);

    if (peers.length === 0) return null;

    const block = document.createElement("div");
    block.className = "conflicts";
    const h = document.createElement("h3");
    h.textContent = `conflicts with ${peers.length}`;
    block.appendChild(h);
    const ul = document.createElement("ul");
    const byId = new Map(this.deps.observations.map((o) => [o.id, o]));
    for (const id of peers) {
      const peer = byId.get(id);
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.textContent = peer ? peer.title : id;
      a.addEventListener("click", () => this.deps.onJumpTo(id));
      li.appendChild(a);
      ul.appendChild(li);
    }
    block.appendChild(ul);
    return block;
  }
}

function req(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el;
}

function formatTimestamp(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t).toLocaleString();
}
