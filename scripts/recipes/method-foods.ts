import type { MethodFoods } from "./import.ts";

const ROLL_IS_A_VERB = { contains: false, why: "The method says to roll something up. It names no bread." };

export const METHOD_FOODS: MethodFoods = {
  "Korean Tuna Mayo Rice Bowl": {
    butter: { contains: true, why: "The method fries the onion in butter or oil." },
  },
  "Scallion Egg Pancake (Jidan Bing)": {
    "soy-sauce": { contains: true, why: "The method says to dip the pancake in soy." },
    baguette: ROLL_IS_A_VERB,
  },
  "Sinangag at Itlog (Garlic Rice & Egg)": {
    "fried-garlic": {
      contains: false,
      why: "The crispy garlic is the listed garlic cloves, fried in the first step.",
    },
  },
  "Prawn Vermicelli Salad Bowl (Bún Tôm)": {
    "wheat-noodles": { contains: false, why: "The noodles are the listed rice vermicelli." },
  },
  "Thai Green Curry Chicken": {
    "thickened-cream": { contains: false, why: "The cream is coconut cream from the listed coconut milk." },
  },
  "Cauliflower and Potato Korma with Cashews": {
    "thickened-cream": { contains: false, why: "The cashew cream is the listed cashews blended with water." },
  },
  "Gyeran Mari (Korean Rolled Omelette) Box": { baguette: ROLL_IS_A_VERB },
  "Quick Tuna Kimbap": { baguette: ROLL_IS_A_VERB },
  "Sweet Potato and Black Bean Enchiladas": { baguette: ROLL_IS_A_VERB },
  "Beef Albóndigas in Chipotle Tomato Broth": { baguette: ROLL_IS_A_VERB },
  "Red Lentil Dal with Garlic Ghee and Rice": {
    "canned-dhal": {
      contains: false,
      why: "The dal in the method is this dish, cooked from the listed lentils.",
    },
  },
  "Canh Chua Cá (Vietnamese Sour Fish Soup)": {
    "fried-garlic": { contains: false, why: "The fried garlic is the listed garlic cloves, fried in oil." },
  },
  "Soy Sauce Chow Mein": {
    "cooking-oil": {
      contains: true,
      why: "The noodles are fried in oil. The listed sesame oil is added at the end.",
    },
  },
};
