import type { Observation } from "../engram/types";

export class Tooltip {
  private readonly el: HTMLElement;

  constructor() {
    const existing = document.getElementById("tooltip");
    if (existing) {
      this.el = existing;
    } else {
      this.el = document.createElement("div");
      this.el.id = "tooltip";
      const topic = document.createElement("div");
      topic.className = "tooltip-topic";
      const title = document.createElement("div");
      title.className = "tooltip-title";
      this.el.appendChild(topic);
      this.el.appendChild(title);
      document.body.appendChild(this.el);
    }
  }

  show(observation: Observation, x: number, y: number): void {
    const topic = this.el.querySelector(".tooltip-topic") as HTMLElement | null;
    const title = this.el.querySelector(".tooltip-title") as HTMLElement | null;
    if (topic) topic.textContent = observation.topic;
    if (title) title.textContent = observation.title;
    this.el.style.left = `${x + 14}px`;
    this.el.style.top = `${y + 14}px`;
    this.el.style.display = "block";
  }

  hide(): void {
    this.el.style.display = "none";
  }
}
