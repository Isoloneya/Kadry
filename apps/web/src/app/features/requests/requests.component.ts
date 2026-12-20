import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "../../shared/icon.component";
import { Balances } from "../../shared/balances.component";
import { History } from "../../shared/history.component";
@Component({
  imports: [RouterLink, IconComponent, Balances, History],
  template: ` <div class="row heading">
      <h1>Мої заявки</h1>
      <a class="primary" routerLink="/requests/new"
        ><ico name="plus" [size]="20" />Нова заявка</a
      >
    </div>
    <balances /><history-list />`,
})
export class Requests {}
