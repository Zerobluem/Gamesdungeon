import {
  AfterViewInit,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  input,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  ChartType,
  DoughnutController,
  Legend,
  LinearScale,
  PieController,
  Tooltip,
} from 'chart.js';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Legend,
  LinearScale,
  PieController,
  Tooltip
);

@Component({
  selector: 'gv-chart-canvas',
  standalone: true,
  template: `
    <div class="chart-wrap" [style.height.px]="height()">
      <canvas #canvas></canvas>
    </div>
  `,
  styles: [
    `
      .chart-wrap {
        position: relative;
        width: 100%;
      }
    `,
  ],
})
export class ChartCanvasComponent implements AfterViewInit, OnChanges, OnDestroy {
  readonly type = input.required<ChartType>();
  readonly labels = input.required<string[]>();
  readonly data = input.required<number[]>();
  readonly datasetLabel = input<string>('Value');
  readonly colors = input<string[]>([
    '#8B5CF6',
    '#06B6D4',
    '#22C55E',
    '#F59E0B',
    '#EC4899',
    '#6366F1',
    '#14B8A6',
    '#F97316',
  ]);
  readonly height = input<number>(260);
  readonly horizontal = input<boolean>(false);

  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  private chart: Chart | null = null;
  private viewReady = false;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.renderChart();
  }

  ngOnChanges(_changes: SimpleChanges): void {
    if (this.viewReady) {
      this.renderChart();
    }
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
    this.chart = null;
  }

  private renderChart(): void {
    this.chart?.destroy();
    const ctx = this.canvasRef.nativeElement.getContext('2d');
    if (!ctx) return;

    const isCircular = this.type() === 'doughnut' || this.type() === 'pie';
    const config: ChartConfiguration = {
      type: this.type(),
      data: {
        labels: this.labels(),
        datasets: [
          {
            label: this.datasetLabel(),
            data: this.data(),
            backgroundColor: this.colors(),
            borderColor: isCircular ? '#11151D' : 'transparent',
            borderWidth: isCircular ? 2 : 0,
            borderRadius: isCircular ? 0 : 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: !isCircular && this.horizontal() ? 'y' : 'x',
        plugins: {
          legend: {
            display: isCircular,
            position: 'bottom',
            labels: {
              color: '#94A3B8',
              boxWidth: 12,
              padding: 14,
              font: { size: 12, family: 'Inter, sans-serif' },
            },
          },
          tooltip: {
            backgroundColor: '#090B10',
            borderColor: '#252D3A',
            borderWidth: 1,
            titleColor: '#F1F5F9',
            bodyColor: '#CBD5E1',
            padding: 10,
          },
        },
        scales: isCircular
          ? undefined
          : {
              x: {
                grid: { color: 'rgba(37, 45, 58, 0.45)' },
                ticks: { color: '#94A3B8', font: { size: 11 } },
              },
              y: {
                grid: { color: 'rgba(37, 45, 58, 0.45)' },
                ticks: { color: '#94A3B8', font: { size: 11 } },
              },
            },
      },
    };

    this.chart = new Chart(ctx, config);
  }
}
