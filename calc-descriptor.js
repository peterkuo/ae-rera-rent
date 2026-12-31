'use strict';
// Auto-generated calculator-kit descriptor payload for classic script & CommonJS adapters.
(function (root) {
  const descriptor = Object.freeze({
  "schemaVersion": "1.0.0",
  "id": "ae-rera-rent",
  "revision": "1.0.0",
  "mode": "production",
  "templates": [
    "A",
    "C",
    "D"
  ],
  "crossPeriodPolicy": "eventDate",
  "LAW_META": {
    "region": "AE",
    "jurisdiction": "AE-Dubai",
    "taxYear": "2025-2026",
    "effectiveFrom": "2013-12-21",
    "effectiveTo": "2026-12-31",
    "reviewDue": "2027-01-15",
    "authority": "Dubai Land Department (DLD) / RERA",
    "officialUrl": "https://dubailand.gov.ae/en/eservices/rental-index/rental-index/",
    "checkedAt": "2026-12-31",
    "timeZone": "Asia/Dubai",
    "sources": [
      "Dubai Decree No. 43 of 2013 Determining Rent Increase for Real Property in the Emirate of Dubai (0%/5%/10%/15%/20% slabs)",
      "Dubai Law No. 26 of 2007 as amended by Law No. 33 of 2008, Article 14 (90-day written renewal notice rule)"
    ],
    "exclusions": [
      "Non-Dubai emirates (Abu Dhabi, Sharjah, etc.) and short-term holiday homes outside Ejari tenancy law",
      "Contractual exceptions agreed mutually in writing or RDC tribunal awards"
    ],
    "assumptions": [
      "Current Ejari annual rent and RERA Smart Rental Index comparable average must both be strictly positive (> 0 AED)",
      "Monetary outputs rounded half-up to integer fils (1 AED = 100 fils); cheque split conserves exact total fils"
    ]
  },
  "ruleSets": [
    {
      "id": "ae-dld-decree43-2013-2026",
      "from": "2013-12-21",
      "toExclusive": "2027-01-01",
      "paramsRef": "ae2026"
    }
  ],
  "format": {
    "currency": "AED",
    "moneyDigits": 2,
    "decimal": ".",
    "group": ",",
    "date": "YYYY-MM-DD",
    "rounding": "HALF_UP"
  },
  "inputs": [
    {
      "id": "currentAnnualRentAed",
      "type": "money",
      "min": "1",
      "max": "10000000000",
      "default": "80000.00",
      "allowGrouping": true,
      "privacy": "private",
      "required": true
    },
    {
      "id": "reraAverageRentAed",
      "type": "money",
      "min": "1",
      "max": "10000000000",
      "default": "100000.00",
      "allowGrouping": true,
      "privacy": "private",
      "required": true
    },
    {
      "id": "proposedRentAed",
      "type": "money",
      "min": "0",
      "max": "10000000000",
      "default": "0.00",
      "emptyValue": "0",
      "allowGrouping": true,
      "privacy": "private",
      "required": false
    },
    {
      "id": "noticeCheckMode",
      "type": "enum",
      "options": [
        "pending",
        "entered"
      ],
      "default": "entered",
      "privacy": "public",
      "required": true
    },
    {
      "id": "noticeDaysBeforeExpiry",
      "type": "integer",
      "min": "-36500",
      "max": "36500",
      "default": "90",
      "signed": true,
      "allowGrouping": false,
      "privacy": "public",
      "required": true
    },
    {
      "id": "customNoticeEnabled",
      "type": "boolean",
      "default": false,
      "privacy": "public",
      "required": true
    },
    {
      "id": "customNoticeDays",
      "type": "integer",
      "min": "1",
      "max": "365",
      "default": "90",
      "allowGrouping": false,
      "privacy": "public",
      "required": true
    },
    {
      "id": "cheques",
      "type": "enum",
      "options": [
        "1",
        "2",
        "4",
        "6",
        "12"
      ],
      "default": "4",
      "privacy": "public",
      "required": true
    }
  ],
  "presets": [
    {
      "id": "dubai-sample-90k-vs-115k",
      "kind": "synthetic",
      "values": {
        "currentAnnualRentAed": "90000.00",
        "reraAverageRentAed": "115000.00",
        "proposedRentAed": "110000.00",
        "noticeCheckMode": "pending",
        "noticeDaysBeforeExpiry": "90",
        "customNoticeEnabled": false,
        "customNoticeDays": "90",
        "cheques": "4"
      }
    },
    {
      "id": "dubai-late-notice-60d",
      "kind": "synthetic",
      "values": {
        "currentAnnualRentAed": "65000.00",
        "reraAverageRentAed": "100000.00",
        "proposedRentAed": "74750.00",
        "noticeCheckMode": "entered",
        "noticeDaysBeforeExpiry": "60",
        "customNoticeEnabled": false,
        "customNoticeDays": "90",
        "cheques": "4"
      }
    }
  ],
  "params": {
    "ae2026": {
      "maxRentFils": "10000000000",
      "defaultNoticeDays": "90",
      "maxCustomNoticeDays": "365",
      "slab1MaxPct": "10",
      "slab2MaxPct": "20",
      "slab3MaxPct": "30",
      "slab4MaxPct": "40",
      "capSlab0Pct": "0",
      "capSlab1Pct": "5",
      "capSlab2Pct": "10",
      "capSlab3Pct": "15",
      "capSlab4Pct": "20",
      "chequeCountMap": {
        "1": {
          "count": "1"
        },
        "2": {
          "count": "2"
        },
        "4": {
          "count": "4"
        },
        "6": {
          "count": "6"
        },
        "12": {
          "count": "12"
        }
      }
    }
  },
  "nodes": [
    {
      "id": "checkedCurrentFils",
      "op": "round.clamp",
      "args": [
        "$in.currentAnnualRentAed"
      ],
      "hardMin": {
        "int": "1"
      },
      "hardMax": "$p.maxRentFils",
      "errorField": "currentAnnualRentAed"
    },
    {
      "id": "checkedIndexFils",
      "op": "round.clamp",
      "args": [
        "$in.reraAverageRentAed"
      ],
      "hardMin": {
        "int": "1"
      },
      "hardMax": "$p.maxRentFils",
      "errorField": "reraAverageRentAed"
    },
    {
      "id": "checkedProposedFils",
      "op": "round.clamp",
      "args": [
        "$in.proposedRentAed"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxRentFils",
      "errorField": "proposedRentAed"
    },
    {
      "id": "rawCustomNoticeDays",
      "op": "logic.if",
      "args": [
        "$in.customNoticeEnabled",
        "$in.customNoticeDays",
        "$p.defaultNoticeDays"
      ]
    },
    {
      "id": "checkedCustomNoticeDays",
      "op": "round.clamp",
      "args": [
        "$n.rawCustomNoticeDays"
      ],
      "hardMin": {
        "int": "1"
      },
      "hardMax": "$p.maxCustomNoticeDays",
      "errorField": "customNoticeDays"
    },
    {
      "id": "requiredNoticeDaysRaw",
      "op": "logic.if",
      "args": [
        "$in.customNoticeEnabled",
        "$n.checkedCustomNoticeDays",
        "$p.defaultNoticeDays"
      ]
    },
    {
      "id": "requiredNoticeDays",
      "op": "math.add",
      "args": [
        "$n.requiredNoticeDaysRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "isNoticeEntered",
      "op": "logic.eq",
      "args": [
        "$in.noticeCheckMode",
        {
          "literal": "entered"
        }
      ]
    },
    {
      "id": "isNoticeAfterExpiryRaw",
      "op": "logic.lt",
      "args": [
        "$in.noticeDaysBeforeExpiry",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "isNoticeShortRaw",
      "op": "logic.lt",
      "args": [
        "$in.noticeDaysBeforeExpiry",
        "$n.requiredNoticeDays"
      ]
    },
    {
      "id": "noticeIsAfterExpiry",
      "op": "logic.and",
      "args": [
        "$n.isNoticeEntered",
        "$n.isNoticeAfterExpiryRaw"
      ]
    },
    {
      "id": "noticeBlocksIncrease",
      "op": "logic.and",
      "args": [
        "$n.isNoticeEntered",
        "$n.isNoticeShortRaw"
      ]
    },
    {
      "id": "rawGapFils",
      "op": "math.sub",
      "args": [
        "$n.checkedIndexFils",
        "$n.checkedCurrentFils"
      ]
    },
    {
      "id": "gapFils",
      "op": "math.max",
      "args": [
        {
          "int": "0"
        },
        "$n.rawGapFils"
      ]
    },
    {
      "id": "gapScaled100",
      "op": "math.mul",
      "args": [
        "$n.gapFils",
        {
          "int": "100"
        }
      ]
    },
    {
      "id": "belowPctBps",
      "op": "math.mulDivRound",
      "args": [
        "$n.gapFils",
        {
          "int": "10000"
        },
        "$n.checkedIndexFils"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "belowPctMilli",
      "op": "math.mulDivRound",
      "args": [
        "$n.gapFils",
        {
          "int": "100000"
        },
        "$n.checkedIndexFils"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "t10",
      "op": "math.mul",
      "args": [
        "$n.checkedIndexFils",
        "$p.slab1MaxPct"
      ]
    },
    {
      "id": "t20",
      "op": "math.mul",
      "args": [
        "$n.checkedIndexFils",
        "$p.slab2MaxPct"
      ]
    },
    {
      "id": "t30",
      "op": "math.mul",
      "args": [
        "$n.checkedIndexFils",
        "$p.slab3MaxPct"
      ]
    },
    {
      "id": "t40",
      "op": "math.mul",
      "args": [
        "$n.checkedIndexFils",
        "$p.slab4MaxPct"
      ]
    },
    {
      "id": "le10",
      "op": "logic.lte",
      "args": [
        "$n.gapScaled100",
        "$n.t10"
      ]
    },
    {
      "id": "le20",
      "op": "logic.lte",
      "args": [
        "$n.gapScaled100",
        "$n.t20"
      ]
    },
    {
      "id": "le30",
      "op": "logic.lte",
      "args": [
        "$n.gapScaled100",
        "$n.t30"
      ]
    },
    {
      "id": "le40",
      "op": "logic.lte",
      "args": [
        "$n.gapScaled100",
        "$n.t40"
      ]
    },
    {
      "id": "slabAfter30",
      "op": "logic.if",
      "args": [
        "$n.le40",
        {
          "int": "3"
        },
        {
          "int": "4"
        }
      ]
    },
    {
      "id": "slabAfter20",
      "op": "logic.if",
      "args": [
        "$n.le30",
        {
          "int": "2"
        },
        "$n.slabAfter30"
      ]
    },
    {
      "id": "slabAfter10",
      "op": "logic.if",
      "args": [
        "$n.le20",
        {
          "int": "1"
        },
        "$n.slabAfter20"
      ]
    },
    {
      "id": "slabIndex",
      "op": "logic.if",
      "args": [
        "$n.le10",
        {
          "int": "0"
        },
        "$n.slabAfter10"
      ]
    },
    {
      "id": "capAfter30",
      "op": "logic.if",
      "args": [
        "$n.le40",
        "$p.capSlab3Pct",
        "$p.capSlab4Pct"
      ]
    },
    {
      "id": "capAfter20",
      "op": "logic.if",
      "args": [
        "$n.le30",
        "$p.capSlab2Pct",
        "$n.capAfter30"
      ]
    },
    {
      "id": "capAfter10",
      "op": "logic.if",
      "args": [
        "$n.le20",
        "$p.capSlab1Pct",
        "$n.capAfter20"
      ]
    },
    {
      "id": "indexCapPctRaw",
      "op": "logic.if",
      "args": [
        "$n.le10",
        "$p.capSlab0Pct",
        "$n.capAfter10"
      ]
    },
    {
      "id": "indexCapPct",
      "op": "math.add",
      "args": [
        "$n.indexCapPctRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "effectiveCapPct",
      "op": "logic.if",
      "args": [
        "$n.noticeBlocksIncrease",
        {
          "int": "0"
        },
        "$n.indexCapPct"
      ]
    },
    {
      "id": "indexMaxIncreaseFils",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedCurrentFils",
        "$n.indexCapPct",
        {
          "int": "100"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "indexMaxAllowedFils",
      "op": "math.add",
      "args": [
        "$n.checkedCurrentFils",
        "$n.indexMaxIncreaseFils"
      ]
    },
    {
      "id": "maxIncreaseFils",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedCurrentFils",
        "$n.effectiveCapPct",
        {
          "int": "100"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "maxNewRentFils",
      "op": "math.add",
      "args": [
        "$n.checkedCurrentFils",
        "$n.maxIncreaseFils"
      ]
    },
    {
      "id": "monthlyFils",
      "op": "math.mulDivRound",
      "args": [
        "$n.maxNewRentFils",
        {
          "int": "1"
        },
        {
          "int": "12"
        }
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "chequeCountRaw",
      "op": "lookup.exact",
      "args": [
        "$p.chequeCountMap",
        "$in.cheques"
      ],
      "field": "count"
    },
    {
      "id": "chequeCount",
      "op": "math.add",
      "args": [
        "$n.chequeCountRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "chequeBaseFils",
      "op": "math.divRound",
      "args": [
        "$n.maxNewRentFils",
        "$n.chequeCount"
      ],
      "rounding": "FLOOR"
    },
    {
      "id": "chequeBaseTotalFils",
      "op": "math.mul",
      "args": [
        "$n.chequeBaseFils",
        "$n.chequeCount"
      ]
    },
    {
      "id": "chequeRemainderFils",
      "op": "math.sub",
      "args": [
        "$n.maxNewRentFils",
        "$n.chequeBaseTotalFils"
      ]
    },
    {
      "id": "hasProposed",
      "op": "logic.gt",
      "args": [
        "$n.checkedProposedFils",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "proposedDiffRaw",
      "op": "math.sub",
      "args": [
        "$n.checkedProposedFils",
        "$n.checkedCurrentFils"
      ]
    },
    {
      "id": "proposedIncreaseFils",
      "op": "logic.if",
      "args": [
        "$n.hasProposed",
        "$n.proposedDiffRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "overCapRaw",
      "op": "math.sub",
      "args": [
        "$n.checkedProposedFils",
        "$n.maxNewRentFils"
      ]
    },
    {
      "id": "overCapFils",
      "op": "logic.if",
      "args": [
        "$n.hasProposed",
        "$n.overCapRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "isOverCapRaw",
      "op": "logic.gt",
      "args": [
        "$n.overCapRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "isOverCap",
      "op": "logic.and",
      "args": [
        "$n.hasProposed",
        "$n.isOverCapRaw"
      ]
    },
    {
      "id": "isDecreaseRaw",
      "op": "logic.lt",
      "args": [
        "$n.proposedDiffRaw",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "isProposedDecrease",
      "op": "logic.and",
      "args": [
        "$n.hasProposed",
        "$n.isDecreaseRaw"
      ]
    }
  ],
  "outputs": [
    {
      "id": "currentFils",
      "ref": "$n.checkedCurrentFils",
      "type": "money"
    },
    {
      "id": "indexFils",
      "ref": "$n.checkedIndexFils",
      "type": "money"
    },
    {
      "id": "proposedFils",
      "ref": "$n.checkedProposedFils",
      "type": "money"
    },
    {
      "id": "gapFils",
      "ref": "$n.gapFils",
      "type": "money"
    },
    {
      "id": "belowPctBps",
      "ref": "$n.belowPctBps",
      "type": "integer",
      "unit": "bps"
    },
    {
      "id": "belowPctMilli",
      "ref": "$n.belowPctMilli",
      "type": "integer",
      "unit": "milliPct"
    },
    {
      "id": "slabIndex",
      "ref": "$n.slabIndex",
      "type": "integer",
      "unit": "slab"
    },
    {
      "id": "indexCapPct",
      "ref": "$n.indexCapPct",
      "type": "integer",
      "unit": "%"
    },
    {
      "id": "effectiveCapPct",
      "ref": "$n.effectiveCapPct",
      "type": "integer",
      "unit": "%"
    },
    {
      "id": "requiredNoticeDays",
      "ref": "$n.requiredNoticeDays",
      "type": "integer",
      "unit": "days"
    },
    {
      "id": "noticeIsAfterExpiry",
      "ref": "$n.noticeIsAfterExpiry",
      "type": "boolean"
    },
    {
      "id": "noticeBlocksIncrease",
      "ref": "$n.noticeBlocksIncrease",
      "type": "boolean"
    },
    {
      "id": "indexMaxIncreaseFils",
      "ref": "$n.indexMaxIncreaseFils",
      "type": "money"
    },
    {
      "id": "indexMaxAllowedFils",
      "ref": "$n.indexMaxAllowedFils",
      "type": "money"
    },
    {
      "id": "maxIncreaseFils",
      "ref": "$n.maxIncreaseFils",
      "type": "money"
    },
    {
      "id": "maxNewRentFils",
      "ref": "$n.maxNewRentFils",
      "type": "money"
    },
    {
      "id": "monthlyFils",
      "ref": "$n.monthlyFils",
      "type": "money"
    },
    {
      "id": "chequeCount",
      "ref": "$n.chequeCount",
      "type": "integer",
      "unit": "cheques"
    },
    {
      "id": "chequeBaseFils",
      "ref": "$n.chequeBaseFils",
      "type": "money"
    },
    {
      "id": "chequeRemainderFils",
      "ref": "$n.chequeRemainderFils",
      "type": "money"
    },
    {
      "id": "proposedIncreaseFils",
      "ref": "$n.proposedIncreaseFils",
      "type": "money"
    },
    {
      "id": "overCapFils",
      "ref": "$n.overCapFils",
      "type": "money"
    },
    {
      "id": "isOverCap",
      "ref": "$n.isOverCap",
      "type": "boolean"
    },
    {
      "id": "isProposedDecrease",
      "ref": "$n.isProposedDecrease",
      "type": "boolean"
    }
  ],
  "layout": {
    "blocks": [
      {
        "type": "header"
      },
      {
        "type": "kpi",
        "refs": [
          "maxNewRentFils",
          "indexCapPct",
          "effectiveCapPct",
          "chequeBaseFils"
        ]
      },
      {
        "type": "quickInputs"
      },
      {
        "type": "breakdown"
      },
      {
        "type": "actions"
      },
      {
        "type": "sources"
      }
    ],
    "mobileTabs": [
      "input",
      "detail"
    ]
  },
  "privacy": {
    "storage": "optIn",
    "share": "allowlist",
    "shareFields": [
      "cheques",
      "customNoticeEnabled",
      "customNoticeDays"
    ],
    "allowSensitiveShare": false
  },
  "oracles": {
    "manifest": "tools/oracles/index.json",
    "required": [
      "AE-RERA-SPOT-1-10PCT-BOUNDARY",
      "AE-RERA-SPOT-2-15PCT-BELOW",
      "AE-RERA-SPOT-3-25PCT-BELOW",
      "AE-RERA-SPOT-4-45PCT-BELOW",
      "AE-RERA-SPOT-5-LATE-NOTICE-60D",
      "AE-RERA-BOUNDARY-10PCT-PLUS-1AED",
      "AE-RERA-ABOVE-MARKET-RENT",
      "AE-RERA-CHEQUE-SPLIT-ODD-FILS"
    ]
  },
  "acceptance": {
    "capabilities": [
      "amount",
      "boundary",
      "field"
    ],
    "print": true,
    "offline": true
  }
});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = descriptor;
  } else {
    root.CalculatorDescriptor = descriptor;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
