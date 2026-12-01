"use client";

type Wave = OscillatorType;

/**
 * Sons do kanban gerados com Web Audio (sem arquivos de áudio).
 *
 * Navegadores só liberam áudio depois de uma interação do usuário com a página,
 * então o contexto começa "suspenso" e é destravado no primeiro clique/toque.
 */
export class KitchenSounds {
  private ctx: AudioContext | null = null;

  private context(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    return this.ctx;
  }

  get isBlocked(): boolean {
    const ctx = this.context();
    return !ctx || ctx.state !== "running";
  }

  async unlock(): Promise<boolean> {
    const ctx = this.context();
    if (!ctx) return false;
    if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
    return ctx.state === "running";
  }

  private tone(frequency: number, startIn: number, duration: number, wave: Wave = "sine", volume = 0.25) {
    const ctx = this.context();
    if (!ctx || ctx.state !== "running") return;

    const start = ctx.currentTime + startIn;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, start);
    // Envelope curto para não "estalar" no início/fim do som.
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  /** Pedido novo: "ding-dong" duas vezes — dá para ouvir com a cozinha cheia. */
  newOrder() {
    [0, 0.9].forEach((offset) => {
      this.tone(988, offset, 0.45, "sine", 0.3);
      this.tone(784, offset + 0.28, 0.6, "sine", 0.3);
    });
  }

  /** Pedido entrou em atenção: um toque curto e suave. */
  warning() {
    this.tone(660, 0, 0.25, "triangle", 0.22);
    this.tone(660, 0.3, 0.25, "triangle", 0.22);
  }

  /** Pedido atrasado: alarme de três bipes, mais grave e insistente. */
  late() {
    [0, 0.22, 0.44, 0.9, 1.12, 1.34].forEach((offset) => this.tone(440, offset, 0.16, "square", 0.16));
  }
}
