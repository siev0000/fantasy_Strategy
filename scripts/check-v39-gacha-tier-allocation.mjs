import assert from 'node:assert/strict';
import {allocateV39GachaTierLevels} from '../frontend/src/lib/v39-gacha-tier-allocation.mjs';
const cases=[
  {
    "classes": [
      {
        "name": "スライム",
        "tier": 1
      }
    ],
    "targetTier": 1,
    "totalLevel": 10,
    "expected": {
      "スライム": 10
    }
  },
  {
    "classes": [
      {
        "name": "リザード",
        "tier": 1
      },
      {
        "name": "ティラノサウロス",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 15,
    "expected": {
      "リザード": 10,
      "ティラノサウロス": 5
    }
  },
  {
    "classes": [
      {
        "name": "リザード",
        "tier": 1
      },
      {
        "name": "ティラノサウロス",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 11,
    "expected": {
      "リザード": 10,
      "ティラノサウロス": 1
    }
  },
  {
    "classes": [
      {
        "name": "エレファント",
        "tier": 1
      },
      {
        "name": "マンモス",
        "tier": 2
      },
      {
        "name": "インペリアルマンモス",
        "tier": 3
      }
    ],
    "targetTier": 3,
    "totalLevel": 25,
    "expected": {
      "エレファント": 10,
      "マンモス": 10,
      "インペリアルマンモス": 5
    }
  },
  {
    "classes": [
      {
        "name": "エレファント",
        "tier": 1
      },
      {
        "name": "マンモス",
        "tier": 2
      },
      {
        "name": "インペリアルマンモス",
        "tier": 3
      }
    ],
    "targetTier": 3,
    "totalLevel": 21,
    "expected": {
      "エレファント": 10,
      "マンモス": 10,
      "インペリアルマンモス": 1
    }
  },
  {
    "classes": [
      {
        "name": "精霊1",
        "tier": 1
      },
      {
        "name": "精霊2",
        "tier": 2
      },
      {
        "name": "精霊3",
        "tier": 3
      },
      {
        "name": "精霊4",
        "tier": 4
      }
    ],
    "targetTier": 4,
    "totalLevel": 31,
    "expected": {
      "精霊1": 10,
      "精霊2": 10,
      "精霊3": 10,
      "精霊4": 1
    }
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 1
      },
      {
        "name": "c",
        "tier": 1
      },
      {
        "name": "d",
        "tier": 2
      },
      {
        "name": "e",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 11,
    "expected": {
      "a": 4,
      "b": 3,
      "c": 3,
      "d": 1,
      "e": 0
    }
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 2
      },
      {
        "name": "c",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 15,
    "expected": {
      "a": 10,
      "b": 3,
      "c": 2
    }
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 11,
    "expected": {
      "a": 10,
      "b": 1
    }
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 3
      }
    ],
    "targetTier": 3,
    "totalLevel": 25,
    "reason": "missing-tier"
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "a",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 15,
    "reason": "conflicting-class-tier"
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 3
      }
    ],
    "targetTier": 2,
    "totalLevel": 15,
    "reason": "invalid-class"
  },
  {
    "classes": [
      {
        "name": "a",
        "tier": 1
      },
      {
        "name": "b",
        "tier": 2
      }
    ],
    "targetTier": 2,
    "totalLevel": 10,
    "reason": "invalid-level-budget"
  },
  {
    "classes": [],
    "targetTier": 1,
    "totalLevel": 10,
    "reason": "invalid-input"
  }
];
for(const {expected,reason,...input} of cases){
  const actual=allocateV39GachaTierLevels({...input,lowerTierBudget:10});
  if(expected){
    assert.equal(actual.ok,true);
    assert.deepEqual(actual.levelsByClass,expected);
    assert.equal(Object.values(actual.levelsByClass).reduce((sum,level)=>sum+level,0),input.totalLevel);
  }else assert.deepEqual(actual,{ok:false,reason});
}
console.log('gacha tier allocation: '+cases.length+' cases passed');
