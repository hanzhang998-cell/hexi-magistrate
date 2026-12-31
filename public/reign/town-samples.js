// 由 npm run samples:town 生成。
globalThis.ReignTownSamples=[
  {
    "title": "老坊迎亲",
    "hint": "第 121 户长子女已可议婚。登记婚书，或为子弟择校，月末再查街坊的工学打算。",
    "house": 121,
    "game": {
      "version": "hexi-reign-1",
      "scenario": "town",
      "origin": "scholar",
      "ticks": 0,
      "journal": [
        [
          0,
          "living",
          "register"
        ],
        [
          0,
          "civic",
          "open"
        ],
        [
          0,
          "domains",
          "open:normal"
        ],
        [
          0,
          "society",
          "open"
        ],
        [
          0,
          "society",
          "town:open"
        ]
      ]
    }
  },
  {
    "title": "曹家接业",
    "hint": "第 122 户已交割。对照新户主、雇契和课籍，再筛选正在求学的街坊。",
    "house": 122,
    "game": {
      "version": "hexi-reign-1",
      "scenario": "town",
      "origin": "scholar",
      "ticks": 210,
      "journal": [
        [
          0,
          "living",
          "register"
        ],
        [
          0,
          "civic",
          "open"
        ],
        [
          0,
          "domains",
          "open:normal"
        ],
        [
          0,
          "society",
          "open"
        ],
        [
          0,
          "society",
          "town:open"
        ],
        [
          0,
          "society",
          "town:match:121"
        ],
        [
          0,
          "society",
          "town:policy:study"
        ],
        [
          0,
          "office",
          "civil"
        ],
        [
          0,
          "water",
          "seal"
        ],
        [
          0,
          "watershed",
          "bank"
        ],
        [
          0,
          "border",
          "supply"
        ],
        [
          0,
          "office",
          "patrol"
        ],
        [
          0,
          "border",
          "quick"
        ],
        [
          11,
          "water",
          "fair"
        ],
        [
          30,
          "office",
          "patrol"
        ],
        [
          77,
          "border",
          "quick"
        ],
        [
          112,
          "case",
          "report"
        ],
        [
          154,
          "border",
          "quick"
        ],
        [
          171,
          "watershed",
          "clinic"
        ],
        [
          174,
          "watershed",
          "clinic"
        ],
        [
          177,
          "watershed",
          "clinic"
        ]
      ]
    }
  }
];
