import { type GraphToolsService } from '../../../../../services/workspace/editing/graph-tools.service';
import { type NodePosition } from './graph.auto-layout';
import { GRAPH_NODE_HEIGHT, GRAPH_NODE_WIDTH, type PositionedNode } from './graph.types';

const DOUBLE_CLICK_WINDOW_MS: number = 350;
const DRAG_THRESHOLD: number = 6;

interface ConnectionHost {
  readonly nodes: () => readonly PositionedNode[];
  readonly draw: (start: NodePosition, end: NodePosition, source: PositionedNode) => void;
}

/** Owns connection gestures and their delayed single-click action for one graph lifetime. */
export class GraphConnectionGesture {
  private timer: number | null = null;
  private origin: NodePosition | null = null;
  private moved: boolean = false;

  public constructor(
    private readonly tools: Pick<GraphToolsService, 'source' | 'selectSource' | 'cancel' | 'connect'>,
    private readonly host: ConnectionHost,
  ) {}

  public start(position: NodePosition): void {
    this.origin = position;
    this.moved = false;
  }

  public end(): void {
    this.origin = null;
  }

  public preview(source: PositionedNode, position: NodePosition, scale: number): void {
    if (!this.origin) return;

    if (!this.moved) {
      if (Math.hypot(position.x - this.origin.x, position.y - this.origin.y) * scale < DRAG_THRESHOLD) return;

      this.moved = true;
      this.tools.selectSource(source.id);
    }

    if (this.tools.source() === source.id) this.host.draw(this.origin, position, source);
  }

  public finish(source: PositionedNode, position: NodePosition): void {
    if (!this.moved || this.tools.source() !== source.id) return;

    const target: PositionedNode | undefined = this.host
      .nodes()
      .find(
        (node: PositionedNode): boolean =>
          Math.abs(node.x - position.x) <= GRAPH_NODE_WIDTH / 2 && Math.abs(node.y - position.y) <= GRAPH_NODE_HEIGHT / 2,
      );

    this.tools.cancel();

    if (target) void this.tools.connect(source.id, target.id);
  }

  public click(event: MouseEvent | KeyboardEvent, target: PositionedNode): boolean {
    const source: string | null = this.tools.source();

    if (!source) {
      this.tools.selectSource(target.id);

      return false;
    }

    if (source === target.id && event instanceof MouseEvent) return false;

    if (event instanceof MouseEvent) this.schedule(source, target.id);
    else {
      this.tools.cancel();
      void this.tools.connect(source, target.id);
    }

    return true;
  }

  public selfConnect(node: PositionedNode): void {
    this.cancelScheduled();
    this.tools.cancel();
    void this.tools.connect(node.id, node.id);
  }

  public cancelScheduled(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);

    this.timer = null;
  }

  private schedule(source: string, target: string): void {
    this.cancelScheduled();
    this.timer = window.setTimeout((): void => {
      this.timer = null;
      this.tools.cancel();
      void this.tools.connect(source, target);
    }, DOUBLE_CLICK_WINDOW_MS);
  }
}
