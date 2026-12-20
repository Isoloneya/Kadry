import { Component } from "@angular/core";
import { History } from "../../shared/history.component";
@Component({
  imports: [History],
  template: '<h1>Погодження</h1><history-list [approvals]="true"/>',
})
export class Approvals {}
