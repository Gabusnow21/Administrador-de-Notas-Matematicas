import { Component, AfterViewInit, OnDestroy, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { ThemeService } from '../../services/theme';

@Component({
  selector: 'app-info-recompensas',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './info-recompensas.html',
  styleUrls: ['./info-recompensas.css']
})
export class InfoRecompensasComponent implements AfterViewInit, OnDestroy {

  private readonly themeService = inject(ThemeService);
  private readonly charts: Array<{ destroy: () => void }> = [];
  private viewReady = false;

  constructor() {
    // Registrar todos los componentes de Chart.js (controladores, elementos, escalas, plugins)
    Chart.register(...registerables);

    // Chart.js no lee variables CSS: al cambiar el modo claro/oscuro se
    // recrean los gráficos con los colores del tema ya resueltos.
    effect(() => {
      this.themeService.resolvedMode();
      if (this.viewReady) {
        this.destroyCharts();
        this.createCategoryChart();
        this.createProgressChart();
      }
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.createCategoryChart();
    this.createProgressChart();
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  private destroyCharts(): void {
    this.charts.forEach((chart) => chart.destroy());
    this.charts.length = 0;
  }

  /** Valor resuelto de una variable CSS del tema (con fallback claro). */
  private cssVar(name: string, fallback: string): string {
    try {
      const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return value || fallback;
    } catch {
      return fallback;
    }
  }

  private wrapLabel(label: string): string | string[] {
    if (label.length <= 16) return label;
    const words = label.split(' ');
    const lines: string[] = [];
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      if ((currentLine + " " + words[i]).length <= 16) {
        currentLine += " " + words[i];
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
    return lines;
  }

  private createCategoryChart(): void {
    const canvas = document.getElementById('categoryChart') as HTMLCanvasElement;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tickColor = this.cssVar('--color-text-muted', '#64748b');
    const tooltipBg = this.cssVar('--color-text', '#1e293b');
    const tooltipFg = this.cssVar('--color-bg', '#f8f9fa');

    const labelsCategory = ['Materiales', 'Privilegios', 'Académico', 'Experiencias'];

    this.charts.push(new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labelsCategory.map(l => this.wrapLabel(l)),
        datasets: [{
          label: 'Cantidad',
          data: [5, 5, 3, 2],
          backgroundColor: [
            'rgba(16, 185, 129, 0.8)', // Emerald 500
            'rgba(79, 70, 229, 0.8)',  // Indigo 600
            'rgba(245, 158, 11, 0.8)', // Amber 500
            'rgba(168, 85, 247, 0.8)'  // Purple 500
          ],
          borderRadius: 12,
          borderSkipped: false,
          barThickness: 32
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: tooltipFg,
            bodyColor: tooltipFg,
            padding: 12,
            titleFont: { family: 'Outfit', size: 14 },
            bodyFont: { family: 'Outfit', size: 13 },
            cornerRadius: 8
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { display: false },
            ticks: {
              color: tickColor,
              font: { family: 'Outfit', size: 12 },
              stepSize: 1
            }
          },
          x: {
            grid: { display: false },
            ticks: {
              color: tickColor,
              font: { family: 'Outfit', size: 12 }
            }
          }
        }
      }
    }));
  }

  private createProgressChart(): void {
    const canvas = document.getElementById('progressChart') as HTMLCanvasElement;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tickColor = this.cssVar('--color-text-muted', '#64748b');
    const gridColor = this.cssVar('--color-border', '#e2e8f0');
    const tooltipBg = this.cssVar('--color-text', '#1e293b');
    const tooltipFg = this.cssVar('--color-bg', '#f8f9fa');

    const labelsProgress = ['Bronce', 'Plata', 'Oro', 'Épico'];

    this.charts.push(new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labelsProgress,
        datasets: [{
          label: 'Puntos Requeridos',
          data: [50, 150, 350, 500],
          backgroundColor: [
            '#10b981', // Emerald
            '#f59e0b', // Amber
            '#ef4444', // Red
            '#a855f7'  // Purple
          ],
          borderRadius: 8,
          barThickness: 24
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: tooltipBg,
            titleColor: tooltipFg,
            bodyColor: tooltipFg,
            padding: 12,
            titleFont: { family: 'Outfit', size: 14 },
            bodyFont: { family: 'Outfit', size: 13 },
            cornerRadius: 8
          }
        },
        scales: {
          x: {
            max: 550,
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { family: 'Outfit', size: 12 }
            }
          },
          y: {
            grid: { display: false },
            ticks: {
              color: tickColor,
              font: { family: 'Outfit', size: 12, weight: 'bold' }
            }
          }
        }
      }
    }));
  }
}