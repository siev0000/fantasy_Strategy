import {renderV39UnitHeading} from "./v39-unit-heading.js";
import {renderV39DetailTabs,renderV39UnitAbility,renderV39UnitEquipment,renderV39UnitGrowth} from "./v39-unit-detail.js";
import {renderV39UnitSkills} from "./v39-unit-skills.js";
import {skillSortControls} from "./v39-skill-sort.js";

const tabs=[["status","能力"],["skills","スキル"],["equipment","装備"],["growth","成長"]];
const catalogTabs=[["basic","基本"],...tabs];

// Both views inspect the selected unit independently of the main field.
export function renderV39GachaUnitDetail(unit,{tab,skillName,tabAttribute,headerAction="",equipmentAction="",catalog,renderStatusGrid,statusAction}){
  const display={state:null,mapData:null,interactive:false};
  const content=catalog&&tab==="basic"?catalog.basic
    :catalog&&!unit?'<p>データなし</p>'
    :tab==="equipment"?renderV39UnitEquipment(unit)+equipmentAction
    :tab==="growth"?renderV39UnitGrowth(unit,{catalogClasses:catalog?.classes})
    :tab==="skills"?`<div class="technique-list">${renderV39UnitSkills(unit,{...display,expandedName:skillName})}</div>`
    :renderV39UnitAbility(unit,{...display,showMaxHp:true,showMaxAp:true,hideIdentity:!!catalog,compactStats:false,renderStatusGrid,statusAction});
  const header=catalog?"":`<header>${renderV39UnitHeading(unit,{...display,skillSort:tab==='skills'})}${headerAction}</header>`;
  const sort=catalog&&unit&&tab==="skills"?skillSortControls():"";
  return `${header}
    ${renderV39DetailTabs(catalog?catalogTabs:tabs,tab,tabAttribute,sort)}
    <div class="squad-detail-tab-content v39-party-tab-content">
      <div class="squad-detail-tab-panel v39-char-detail-scroll">${content}</div>
    </div>`;
}
