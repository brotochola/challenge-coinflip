const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatMoney = (amount: number): string => money.format(amount);

export const formatMultiplier = (multiplier: number): string => `${multiplier.toFixed(2)}×`;
