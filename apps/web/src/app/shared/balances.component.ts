import { Component, Input, inject } from "@angular/core";
import { DataService } from "../core/data.service";
import { IconComponent } from "./icon.component";
@Component({
  selector: "balances",
  imports: [IconComponent],
  template: ` <div class="balances">
    @for (t of s.data.types; track t.id) {
      @let b = s.balance(t, person);@let theme = themes[(t.id - 1) % 3];
      <article class="balance {{ theme }}">
        <h3>
          <span class="symbol"><ico [name]="theme" /></span>{{ t.name }}
        </h3>
        @if (t.counts_against_balance) {
          <div class="amount">
            {{ b.left }} <span>{{ s.daysLabel(b.left) }} із {{ b.total }}</span>
          </div>
          <p>Залишок на {{ s.year }} рік</p>
        } @else {
          <div class="amount unlimited">Без ліміту</div>
          <p>{{ t.paid ? "Оплачувані дні" : "Без оплати" }}</p>
        }
      </article>
    } @empty {
      <p>HR ще не додав типи відсутностей.</p>
    }
  </div>`,
})
export class Balances {
  s = inject(DataService);
  @Input() person = this.s.me.id;
  themes = ["vacation", "sick", "free"];
}
