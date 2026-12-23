import {renderV39UnitHeading} from "./v39-unit-heading.js";
import {renderV39DetailTabs,renderV39UnitAbility,renderV39UnitEquipment,renderV39UnitGrowth} from "./v39-unit-detail.js";
import {renderV39UnitSkills} from "./v39-unit-skills.js";

const tabs=[["status","能力"],["skills","スキル"],["equipment","装備"],["growth","成長"]];

// Both views inspect the selected unit independently of the main field.
export function renderV39GachaUnitDetail(unit,{tab,skillName,tabAttribute,headerAction="",equipmentAction="",statusIntro=""}){
  const display={state:null,mapData:null,interactive:false};
  const content=tab==="equipment"?renderV39UnitEquipment(unit)+equipmentAction
    :tab==="growth"?renderV39UnitGrowth(unit)
    :tab==="skills"?`<div class="technique-list">${renderV39UnitSkills(unit,{...display,expandedName:skillName})}</div>`
    :statusIntro+renderV39UnitAbility(unit,{...display,showMaxHp:true,showMaxAp:true});
  return `<header>${renderV39UnitHeading(unit,{...display,skillSort:tab==='skills'})}${headerAction}</header>
    ${renderV39DetailTabs(tabs,tab,tabAttribute)}
    <div class="squad-detail-tab-content v39-party-tab-content">
      <div class="squad-detail-tab-panel v39-char-detail-scroll">${content}</div>
    </div>`;
}
