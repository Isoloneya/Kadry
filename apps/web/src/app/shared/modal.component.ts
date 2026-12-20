import {
  Component,
  EventEmitter,
  Input,
  Output,
  HostListener,
} from "@angular/core";
import { A11yModule } from "@angular/cdk/a11y";
import { IconComponent } from "./icon.component";
@Component({
  selector: "modal-box",
  imports: [A11yModule, IconComponent],
  template: ` <div class="shade" (click)="close.emit()"></div>
    <section
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="title"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      class="modal stack"
    >
      <header class="row">
        <h2>{{ title }}</h2>
        <button
          type="button"
          class="icon"
          aria-label="Закрити"
          (click)="close.emit()"
        >
          <ico name="x" />
        </button>
      </header>
      <ng-content />
    </section>`,
})
export class Modal {
  @Input() title = "";
  @Output() close = new EventEmitter<void>();
  @HostListener("document:keydown.escape") escape() {
    this.close.emit();
  }
}
