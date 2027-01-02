// Generated from design/system by pnpm generate. Do not edit.

/** "{accent}" means the same color as `accent`. */
export const colorTokens = {
  "light": {
    "page": "#F4F4F5",
    "card": "#FFFFFF",
    "field": "#EFEFF1",
    "buttonQuiet": "#DFDFE3",
    "line": "#E9E9EC",
    "controlEdge": "#8C8C93",
    "veil": "rgba(24, 24, 27, 0.55)",
    "ink": "#18181B",
    "inkSoft": "#515158",
    "inkMuted": "#5C5C63",
    "onInk": "{card}",
    "accent": "#1F5FD0",
    "onAccent": "#FFFFFF",
    "accentText": "#1F5FD0",
    "accentTextHover": "#17479C",
    "accentTint": "#E3ECFC",
    "profit": "#0A6B4B",
    "loss": "#A33A14",
    "lossFill": "#C2491D",
    "lossTint": "#FBEDE6",
    "onLossTint": "#7A2C10",
    "chartIncome": "{accent}",
    "chartIncomeOnce": "{chartBand}",
    "chartSpending": "#8C8C93",
    "chartOnce": "#A86A00",
    "chartInvesting": "{chartBand}",
    "chartSavings": "#2F8F7F",
    "chartPlan": "{accentText}",
    "chartPaid": "#8C8C93",
    "chartStripe": "#77777E",
    "chartBand": "#9DBDF2",
    "chartSecond": "{chartBand}",
    "chartThird": "#6B6B72"
  },
  "dark": {
    "page": "#000000",
    "card": "#0D0D0F",
    "field": "#1E1E21",
    "buttonQuiet": "#2A2A2E",
    "line": "#232326",
    "controlEdge": "#7E7E83",
    "veil": "rgba(0, 0, 0, 0.6)",
    "ink": "#F2F2F3",
    "inkSoft": "#B8B8BC",
    "inkMuted": "#A3A3A8",
    "onInk": "{card}",
    "accent": "#6EA3FF",
    "onAccent": "#0D0D0F",
    "accentText": "#6EA3FF",
    "accentTextHover": "#A3C4FF",
    "accentTint": "#1B273D",
    "profit": "#5CC9A0",
    "loss": "#F08F6A",
    "lossFill": "#E06A3E",
    "lossTint": "#3A2118",
    "onLossTint": "#F5B79E",
    "chartIncome": "{accent}",
    "chartIncomeOnce": "#C8DCFF",
    "chartSpending": "#7E7E83",
    "chartOnce": "#E0A23A",
    "chartInvesting": "{chartBand}",
    "chartSavings": "#2F8F7F",
    "chartPlan": "{accentText}",
    "chartPaid": "#A3A3A8",
    "chartStripe": "#919196",
    "chartBand": "#34568F",
    "chartSecond": "{chartBand}",
    "chartThird": "#9A9AA0"
  }
} as const;

/** The colors that each accent replaces. Blue is the default and replaces nothing. */
export const accentTokens = {
  "blue": {
    "light": {},
    "dark": {}
  },
  "green": {
    "light": {
      "accent": "#0A7A55",
      "accentText": "#0A6B4B",
      "chartBand": "#5FAE90",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#E4EFE9",
      "chartSavings": "#7350B8"
    },
    "dark": {
      "accent": "#3FB98E",
      "accentText": "#5CC9A0",
      "chartBand": "#2A7A5F",
      "chartIncomeOnce": "#B6E4D4",
      "accentTint": "#242428",
      "chartSavings": "#9C82E0"
    }
  },
  "ink": {
    "light": {
      "accent": "#18181B",
      "accentText": "#18181B",
      "chartBand": "#BDBDC4",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#E9E9EC"
    },
    "dark": {
      "accent": "#F2F2F3",
      "accentText": "#F2F2F3",
      "chartBand": "#6A6A71",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#242428"
    }
  },
  "violet": {
    "light": {
      "accent": "#6B3FD4",
      "accentText": "#6B3FD4",
      "chartBand": "#C0ABF2",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#EDE7FB"
    },
    "dark": {
      "accent": "#A98BFF",
      "accentText": "#A98BFF",
      "chartBand": "#5B4896",
      "chartIncomeOnce": "#DED3FF",
      "accentTint": "#28223B"
    }
  },
  "raspberry": {
    "light": {
      "accent": "#B5206F",
      "accentText": "#B5206F",
      "chartBand": "#EAA6C9",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#FAE6F0"
    },
    "dark": {
      "accent": "#F07AB2",
      "accentText": "#F07AB2",
      "chartBand": "#8A3F66",
      "chartIncomeOnce": "#F9CCE2",
      "accentTint": "#35202E"
    }
  },
  "indigo": {
    "light": {
      "accent": "#4338CA",
      "accentText": "#4338CA",
      "chartBand": "#B1ACF0",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#E8E6FB"
    },
    "dark": {
      "accent": "#8F8CFF",
      "accentText": "#8F8CFF",
      "chartBand": "#4A4796",
      "chartIncomeOnce": "#D4D3FF",
      "accentTint": "#23223A"
    }
  },
  "sky": {
    "light": {
      "accent": "#0B6FA4",
      "accentText": "#0B6FA4",
      "chartBand": "#92CBE8",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#DFF0F9"
    },
    "dark": {
      "accent": "#5CC4F5",
      "accentText": "#5CC4F5",
      "chartBand": "#2A6785",
      "chartIncomeOnce": "#C1E9FB",
      "accentTint": "#192C37"
    }
  },
  "steel": {
    "light": {
      "accent": "#44607F",
      "accentText": "#44607F",
      "chartBand": "#B0C0D2",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#E6ECF2"
    },
    "dark": {
      "accent": "#A3BAD6",
      "accentText": "#A3BAD6",
      "chartBand": "#50647D",
      "chartIncomeOnce": "#DCE5EF",
      "accentTint": "#242B34"
    }
  },
  "plum": {
    "light": {
      "accent": "#7A3E75",
      "accentText": "#7A3E75",
      "chartBand": "#D3AFD0",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#F4E9F3"
    },
    "dark": {
      "accent": "#D39ACD",
      "accentText": "#D39ACD",
      "chartBand": "#75496F",
      "chartIncomeOnce": "#EED9EC",
      "accentTint": "#30222F"
    }
  },
  "fuchsia": {
    "light": {
      "accent": "#A81BB8",
      "accentText": "#A81BB8",
      "chartBand": "#E6A4EE",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#F9E5FB"
    },
    "dark": {
      "accent": "#EC82F7",
      "accentText": "#EC82F7",
      "chartBand": "#87418F",
      "chartIncomeOnce": "#F8D0FC",
      "accentTint": "#341E3A"
    }
  },
  "yellow": {
    "light": {
      "accent": "#F2BC0C",
      "accentText": "#18181B",
      "chartBand": "#957312",
      "chartIncomeOnce": "{chartBand}",
      "accentTint": "#FDF5D9",
      "onAccent": "#18181B",
      "chartOnce": "#2B6CB0"
    },
    "dark": {
      "accent": "#FFD233",
      "accentText": "#FFD233",
      "chartBand": "#84701F",
      "chartIncomeOnce": "#FFEEB1",
      "accentTint": "#2F2B19",
      "onAccent": "#0D0D0F",
      "chartOnce": "#5E9FE0"
    }
  }
} as const;

export const textTokens = {
  "amountHero": {
    "family": "sans",
    "weight": 700,
    "fontSize": 52,
    "lineHeight": 57,
    "letterSpacing": -1.04
  },
  "amountLarge": {
    "family": "sans",
    "weight": 700,
    "fontSize": 44,
    "lineHeight": 51,
    "letterSpacing": -0.88
  },
  "amount": {
    "family": "sans",
    "weight": 700,
    "fontSize": 28,
    "lineHeight": 34,
    "letterSpacing": 0
  },
  "title": {
    "family": "sans",
    "weight": 700,
    "fontSize": 36,
    "lineHeight": 41,
    "letterSpacing": -0.54
  },
  "heading": {
    "family": "sans",
    "weight": 700,
    "fontSize": 20,
    "lineHeight": 26,
    "letterSpacing": 0
  },
  "subheading": {
    "family": "sans",
    "weight": 700,
    "fontSize": 17,
    "lineHeight": 23,
    "letterSpacing": 0
  },
  "body": {
    "family": "sans",
    "weight": 400,
    "fontSize": 16,
    "lineHeight": 23,
    "letterSpacing": 0
  },
  "bodyStrong": {
    "family": "sans",
    "weight": 600,
    "fontSize": 16,
    "lineHeight": 23,
    "letterSpacing": 0
  },
  "bodyDesktop": {
    "family": "sans",
    "weight": 400,
    "fontSize": 15,
    "lineHeight": 22,
    "letterSpacing": 0
  },
  "bodyDesktopStrong": {
    "family": "sans",
    "weight": 600,
    "fontSize": 15,
    "lineHeight": 22,
    "letterSpacing": 0
  },
  "small": {
    "family": "sans",
    "weight": 400,
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0
  },
  "caption": {
    "family": "sans",
    "weight": 600,
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0
  },
  "formula": {
    "family": "mono",
    "weight": 400,
    "fontSize": 15,
    "lineHeight": 22,
    "letterSpacing": 0
  }
} as const;

export const space = {
  "4": 4,
  "8": 8,
  "12": 12,
  "14": 14,
  "16": 16,
  "20": 20,
  "28": 28,
  "32": 32,
  "56": 56
} as const;

export const radius = {
  "bar": 4,
  "chip": 10,
  "field": 12,
  "row": 14,
  "nav": 16,
  "sheet": 28,
  "card": 20,
  "pill": 26
} as const;

export const size = {
  "touch": 44,
  "control": 48,
  "large": 52,
  "switchWidth": 400,
  "form": 600,
  "page": 1200,
  "phone": 480
} as const;

export const icons = {
  "back": {
    "width": 10,
    "height": 16,
    "lineWidth": 2.2,
    "path": "M8 2 L2 8 L8 14"
  },
  "calendar": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M4 6 H20 V20 H4 Z M4 10.5 H20 M8.5 3.5 V7 M15.5 3.5 V7"
  },
  "check": {
    "width": 14,
    "height": 11,
    "lineWidth": 2.2,
    "path": "M1.5 5.5 L5 9 L12.5 1.5"
  },
  "close": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M6 6 L18 18 M18 6 L6 18"
  },
  "delete": {
    "width": 24,
    "height": 24,
    "lineWidth": 1.5,
    "path": "M8.5 5 H19 A2 2 0 0 1 21 7 V17 A2 2 0 0 1 19 19 H8.5 L3 12 Z M11.5 9.5 L16.5 14.5 M16.5 9.5 L11.5 14.5"
  },
  "device": {
    "width": 24,
    "height": 24,
    "lineWidth": 1.8,
    "path": "M7 3 H17 A1.5 1.5 0 0 1 18.5 4.5 V19.5 A1.5 1.5 0 0 1 17 21 H7 A1.5 1.5 0 0 1 5.5 19.5 V4.5 A1.5 1.5 0 0 1 7 3 Z M10.5 18 H13.5"
  },
  "face": {
    "width": 24,
    "height": 24,
    "lineWidth": 1.5,
    "path": "M3 8 V5 A2 2 0 0 1 5 3 H8 M16 3 H19 A2 2 0 0 1 21 5 V8 M21 16 V19 A2 2 0 0 1 19 21 H16 M8 21 H5 A2 2 0 0 1 3 19 V16 M8.5 8.5 V10 M15.5 8.5 V10 M12 8.5 V12.8 H11 M8.8 15.6 A4.6 4.6 0 0 0 15.2 15.6"
  },
  "fingerprint": {
    "width": 24,
    "height": 24,
    "lineWidth": 1.5,
    "path": "M6 6.2 A8.6 8.6 0 0 1 18 6.2 M4 11.5 A8 8 0 0 1 20 11.5 V13.5 M7 17.8 C7.4 16 7.2 14 7.2 12 A4.8 4.8 0 0 1 16.8 12 C16.8 14.6 16.7 16.6 16 19 M10 20.4 C10.8 17.8 9.8 14.8 10 12.2 A2 2 0 0 1 14 12.2 C14 15.2 14.1 18 13 20.8"
  },
  "forward": {
    "width": 10,
    "height": 16,
    "lineWidth": 2.2,
    "path": "M2 2 L8 8 L2 14"
  },
  "income": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M12 3 V14 M7 9.5 L12 14.5 L17 9.5 M4 17 V20 H20 V17"
  },
  "investments": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M3 17 L9 11 L13 14.5 L21 6 M15.5 6 H21 V11.5"
  },
  "invoices": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M6 3 H15 L19 7 V21 H6 Z M9.5 12 H15.5 M9.5 16 H15.5"
  },
  "minus": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M5 12 H19"
  },
  "more": {
    "width": 24,
    "height": 24,
    "lineWidth": 3.5,
    "path": "M5 12 H5.01 M12 12 H12.01 M19 12 H19.01"
  },
  "open": {
    "width": 12,
    "height": 8,
    "lineWidth": 1.8,
    "path": "M1.5 1.5 L6 6 L10.5 1.5"
  },
  "overview": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M5 20 V11 M12 20 V4 M19 20 V14"
  },
  "plus": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M5 12 H19 M12 5 V19"
  },
  "refresh": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M19.5 12 a7.5 7.5 0 1 1 -2.2 -5.3 L19.5 9 M19.5 4.5 V9 H15"
  },
  "server": {
    "width": 24,
    "height": 24,
    "lineWidth": 1.8,
    "path": "M4 4 H20 V10 H4 Z M4 14 H20 V20 H4 Z M7.5 7 H7.51 M7.5 17 H7.51"
  },
  "settings": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M4 7 H12 M19 7 H20 M15.5 4.5 a2.5 2.5 0 1 0 .01 0 M4 17 H5 M12 17 H20 M8.5 14.5 a2.5 2.5 0 1 0 .01 0"
  },
  "spending": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M3 6 H21 V18 H3 Z M3 10.5 H21 M7 14.5 H10"
  },
  "taxes": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M6 18 L18 6 M7.5 5 a2 2 0 1 0 .01 0 M16.5 15 a2 2 0 1 0 .01 0"
  },
  "trash": {
    "width": 24,
    "height": 24,
    "lineWidth": 2,
    "path": "M4 7 H20 M9.5 7 V4 H14.5 V7 M6.5 7 L7.4 20 H16.6 L17.5 7 M10.2 11 V16 M13.8 11 V16"
  }
} as const;
