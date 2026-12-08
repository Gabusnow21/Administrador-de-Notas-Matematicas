import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-error-display',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="error-container" [class]="containerClass" role="alert" aria-live="assertive">
      <div class="error-icon">
        <i class="bi" [ngClass]="iconClass"></i>
      </div>
      <div class="error-content">
        <h5 class="error-title" *ngIf="title">{{ title }}</h5>
        <p class="error-message">{{ message }}</p>
        <small class="error-details" *ngIf="details">{{ details }}</small>
      </div>
      <div class="error-actions" *ngIf="showRetry || showDismiss">
        <button 
          *ngIf="showRetry" 
          class="btn btn-sm btn-outline-primary"
          (click)="onRetry.emit()"
          [disabled]="loading">
          <span *ngIf="loading" class="spinner-border spinner-border-sm me-1"></span>
          {{ loading ? loadingText : retryText }}
        </button>
        <button 
          *ngIf="showDismiss" 
          class="btn btn-sm btn-outline-secondary"
          (click)="onDismiss.emit()">
          {{ dismissText }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .error-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 2rem;
      margin: 1rem 0;
      background-color: var(--color-surface);
      border: 1px solid color-mix(in srgb, var(--color-danger) 35%, transparent);
      border-radius: var(--radius-md, 8px);
      text-align: center;
    }

    .error-icon {
      font-size: 3rem;
      color: var(--color-danger);
      margin-bottom: 1rem;
    }

    .error-content {
      max-width: 400px;
    }

    .error-title {
      color: var(--color-text);
      margin-bottom: 0.5rem;
      font-weight: 600;
    }

    .error-message {
      color: var(--color-text-secondary);
      margin-bottom: 0.5rem;
    }

    .error-details {
      color: var(--color-text-muted);
      font-size: 0.875rem;
    }

    .error-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 1rem;
    }

    .error-actions .btn {
      min-width: 100px;
    }
  `]
})
export class ErrorDisplayComponent {
  @Input() title: string = 'Error';
  @Input() message: string = 'Ha ocurrido un error inesperado';
  @Input() details: string = '';
  @Input() showRetry: boolean = true;
  @Input() showDismiss: boolean = false;
  @Input() loading: boolean = false;
  @Input() retryText: string = 'Reintentar';
  @Input() loadingText: string = 'Reintentando...';
  @Input() dismissText: string = 'Cerrar';
  @Input() containerClass: string = '';
  @Input() iconClass: string = 'bi-exclamation-triangle-fill';

  @Output() onRetry = new EventEmitter<void>();
  @Output() onDismiss = new EventEmitter<void>();
}
