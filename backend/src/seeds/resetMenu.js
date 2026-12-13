require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');

const CATEGORIES = [
  {
    name: 'Momos',
    description: 'Soft steamed bites served fresh with spicy red chutney',
    image: 'https://plus.unsplash.com/premium_photo-1673769108070-580fe90b8de7?auto=format&fit=crop&w=600&q=80',
    displayOrder: 1,
  },
  {
    name: 'Nuggets',
    description: 'Crispy golden bites served hot with classic dipping sauce',
    image: 'https://images.unsplash.com/photo-1550513008-8cd1a9b590c8?auto=format&fit=crop&w=600&q=80',
    displayOrder: 2,
  },
  {
    name: 'Sandwich',
    description: 'Freshly grilled artisan sandwiches with melty fillings',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    displayOrder: 3,
  },
  {
    name: 'Fries',
    description: 'Crispy golden fries tossed in signature seasonings',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    displayOrder: 4,
  },
  {
    name: 'Pizza',
    description: 'Cheesy, delicious pizzas baked fresh to order',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    displayOrder: 5,
  },
  {
    name: 'Hot Coffee',
    description: 'Freshly brewed hot espresso, cocoa, and classic coffee',
    image: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80',
    displayOrder: 6,
  },
  {
    name: 'Cold Coffee',
    description: 'Chilled, creamy blended coffees for every mood',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    displayOrder: 7,
  },
  {
    name: 'Tea',
    description: 'Fresh & refreshing herbal, floral, and green teas',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    displayOrder: 8,
  },
  {
    name: 'Mocktails',
    description: 'Refreshing chilled mocktails & sparkling coolers',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    displayOrder: 9,
  },
  {
    name: 'Shakes',
    description: 'Thick, creamy milkshakes topped with rich flavours',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    displayOrder: 10,
  },
  {
    name: 'Burgers',
    description: 'Big bites & bold flavours — all burgers include cheese',
    image: 'https://images.unsplash.com/photo-1680803225745-bcfe72a2604c?auto=format&fit=crop&w=600&q=80',
    displayOrder: 11,
  },
];

const MENU_ITEMS = [
  // Momos
  {
    name: 'Veg Momos',
    categoryName: 'Momos',
    price: 80,
    description: 'Soft steamed vegetable momos served with spicy red chutney.',
    image: 'https://plus.unsplash.com/premium_photo-1673769108070-580fe90b8de7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Paneer Momos',
    categoryName: 'Momos',
    price: 100,
    description: 'Steamed dumplings stuffed with spiced cottage cheese and herbs.',
    image: 'https://plus.unsplash.com/premium_photo-1673769108070-580fe90b8de7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Special Momos',
    categoryName: 'Momos',
    price: 120,
    description: 'Chef special stuffed momos served with signature spicy dip.',
    image: 'https://plus.unsplash.com/premium_photo-1673769108070-580fe90b8de7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    isPopular: true,
    preparationTime: 15,
  },

  // Nuggets
  {
    name: 'Chicken Nuggets',
    categoryName: 'Nuggets',
    price: 90,
    description: 'Crispy golden fried chicken nuggets served with dipping sauce.',
    image: 'https://images.unsplash.com/photo-1550513008-8cd1a9b590c8?auto=format&fit=crop&w=600&q=80',
    isVegetarian: false,
    isPopular: true,
    preparationTime: 10,
  },
  {
    name: 'Veg Nuggets',
    categoryName: 'Nuggets',
    price: 80,
    description: 'Crunchy golden vegetable nuggets seasoned with herbs and spices.',
    image: 'https://images.unsplash.com/photo-1550513008-8cd1a9b590c8?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Peri Peri Nuggets',
    categoryName: 'Nuggets',
    price: 100,
    description: 'Crispy nuggets tossed in zesty peri-peri spice blend.',
    image: 'https://images.unsplash.com/photo-1550513008-8cd1a9b590c8?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    preparationTime: 10,
  },

  // Sandwich
  {
    name: 'Veg Grilled Sandwich',
    categoryName: 'Sandwich',
    price: 70,
    description: 'Crispy grilled sandwich layered with fresh garden vegetables and chutney.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Corn Cheese Sandwich',
    categoryName: 'Sandwich',
    price: 80,
    description: 'Sweet golden corn and melted cheese grilled between toasted bread.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Paneer Cheese Sandwich',
    categoryName: 'Sandwich',
    price: 90,
    description: 'Spiced paneer cubes and gooey melted cheese in a toasted sandwich.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Tandoori Sandwich',
    categoryName: 'Sandwich',
    price: 100,
    description: 'Smoky tandoori-spiced filling grilled to golden perfection.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Chocolate Sandwich',
    categoryName: 'Sandwich',
    price: 70,
    description: 'Warm toasted sandwich filled with rich melted chocolate.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Special Sandwich',
    categoryName: 'Sandwich',
    price: 120,
    description: 'Double-layered cafe special grilled sandwich loaded with veggies and cheese.',
    image: 'https://images.unsplash.com/photo-1517652792063-9c3118770d54?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    preparationTime: 15,
  },

  // Fries
  {
    name: 'Fries (Salted)',
    categoryName: 'Fries',
    price: 70,
    description: 'Classic crispy golden french fries lightly seasoned with sea salt.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Masala Fries',
    categoryName: 'Fries',
    price: 90,
    description: 'Crispy fries tossed in tangy Indian masala spice mix.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Peri Peri Fries',
    categoryName: 'Fries',
    price: 100,
    description: 'Hot and crispy fries dusted with fiery peri-peri seasoning.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isPopular: true,
    preparationTime: 10,
  },
  {
    name: 'Cheesey Fries',
    categoryName: 'Fries',
    price: 100,
    description: 'Golden french fries drizzled with rich, creamy melted cheese sauce.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Mexican Fries',
    categoryName: 'Fries',
    price: 110,
    description: 'Loaded fries topped with zesty Mexican spices, salsa, and cheese.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Special Fries',
    categoryName: 'Fries',
    price: 130,
    description: 'Signature loaded fries with house sauces, herbs, and melted cheese.',
    image: 'https://images.unsplash.com/photo-1790900617960-063c216012b7?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    preparationTime: 12,
  },

  // Pizza
  {
    name: 'Veg Pizza',
    categoryName: 'Pizza',
    price: 140,
    description: 'Freshly baked crust topped with bell peppers, onions, tomatoes, and mozzarella.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 18,
  },
  {
    name: 'Corn Pizza',
    categoryName: 'Pizza',
    price: 150,
    description: 'Golden sweet corn and melted mozzarella over tangy pizza sauce.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 18,
  },
  {
    name: 'B. B. Q Pizza',
    categoryName: 'Pizza',
    price: 160,
    description: 'Smoky barbecue sauce base with crisp veggies and mozzarella cheese.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 18,
  },
  {
    name: 'Margherita Pizza',
    categoryName: 'Pizza',
    price: 160,
    description: 'Classic Italian Margherita with rich tomato sauce and melted mozzarella.',
    image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isPopular: true,
    preparationTime: 18,
  },
  {
    name: 'Paneer Pizza',
    categoryName: 'Pizza',
    price: 170,
    description: 'Marinated paneer cubes, onions, and capsicum on a cheesy pizza base.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 20,
  },
  {
    name: 'Tandoori Cheese Pizza',
    categoryName: 'Pizza',
    price: 180,
    description: 'Rich tandoori sauce topped with extra melted cheese and herbs.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 20,
  },
  {
    name: 'Tandoori Paneer Pizza',
    categoryName: 'Pizza',
    price: 190,
    description: 'Char-grilled tandoori paneer with capsicum, red onions, and mozzarella.',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 20,
  },
  {
    name: 'Signature Pizza',
    categoryName: 'Pizza',
    price: 210,
    description: 'Venzo signature loaded pizza with gourmet toppings and extra cheese.',
    image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    isPopular: true,
    preparationTime: 22,
  },

  // Hot Coffee
  {
    name: 'Black Coffee',
    categoryName: 'Hot Coffee',
    price: 20,
    description: 'Pure, bold freshly brewed black coffee.',
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 5,
  },
  {
    name: 'Hot Coffee',
    categoryName: 'Hot Coffee',
    price: 30,
    description: 'Classic warm frothy milk coffee brewed fresh to order.',
    image: 'https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isPopular: true,
    preparationTime: 5,
  },
  {
    name: 'Hot Chocolate',
    categoryName: 'Hot Coffee',
    price: 50,
    description: 'Velvety steamed milk blended with rich dark cocoa.',
    image: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 7,
  },
  {
    name: 'Cappuccino',
    categoryName: 'Hot Coffee',
    price: 70,
    description: 'Rich espresso topped with steamed milk and creamy micro-foam.',
    image: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    isPopular: true,
    preparationTime: 7,
  },

  // Cold Coffee
  {
    name: 'Cold Coffee',
    categoryName: 'Cold Coffee',
    price: 60,
    description: 'Chilled espresso blended with milk and sugar for a smooth refresher.',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isPopular: true,
    preparationTime: 7,
  },
  {
    name: 'Cold Coffee Crush',
    categoryName: 'Cold Coffee',
    price: 70,
    description: 'Iced blended cold coffee with crushed ice and chocolate drizzle.',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Milky Cold Coffee',
    categoryName: 'Cold Coffee',
    price: 80,
    description: 'Extra creamy cold coffee with rich chilled milk.',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Cold Coffee with Ice Cream',
    categoryName: 'Cold Coffee',
    price: 80,
    description: 'Classic cold coffee topped with a scoop of creamy vanilla ice cream.',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Special Cold Coffee',
    categoryName: 'Cold Coffee',
    price: 100,
    description: 'Venzo signature cold coffee topped with whipped cream and chocolate.',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    preparationTime: 10,
  },

  // Tea
  {
    name: 'Green Tea',
    categoryName: 'Tea',
    price: 60,
    description: 'Light, antioxidant-rich brewed green tea.',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 5,
  },
  {
    name: 'Butterfly Pea Tea',
    categoryName: 'Tea',
    price: 70,
    description: 'Vibrant blue herbal infusion with delicate floral notes.',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Hibiscus Tea',
    categoryName: 'Tea',
    price: 70,
    description: 'Refreshing ruby-red hibiscus infusion with a crisp tart finish.',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Rose Tea',
    categoryName: 'Tea',
    price: 70,
    description: 'Fragrant rose petal tea brewed for a soothing, aromatic cup.',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Spearmint Tea',
    categoryName: 'Tea',
    price: 70,
    description: 'Cool and revitalizing fresh spearmint leaf tea.',
    image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },

  // Mocktails
  {
    name: 'Classic Mojito',
    categoryName: 'Mocktails',
    price: 90,
    description: 'Fresh mint leaves, zesty lime, and sparkling soda over crushed ice.',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    isPopular: true,
    preparationTime: 6,
  },
  {
    name: 'Green Apple',
    categoryName: 'Mocktails',
    price: 90,
    description: 'Crisp green apple cooler served chilled with sparkling fizz.',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Lemon Chilli',
    categoryName: 'Mocktails',
    price: 90,
    description: 'Tangy lemon mocktail with a bold hint of chilli spice.',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Virgin Blue Lagoon',
    categoryName: 'Mocktails',
    price: 90,
    description: 'Vibrant blue citrus cooler topped with sparkling soda and lemon.',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },
  {
    name: 'Cumin Soda',
    categoryName: 'Mocktails',
    price: 90,
    description: 'Refreshing roasted cumin and tangy lime sparkling cooler.',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 6,
  },

  // Shakes
  {
    name: 'Vanilla Shake',
    categoryName: 'Shakes',
    price: 90,
    description: 'Smooth and creamy classic vanilla bean milkshake.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Strawberry Shake',
    categoryName: 'Shakes',
    price: 90,
    description: 'Rich strawberry milkshake blended with chilled cream.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: 'Butterscotch Shake',
    categoryName: 'Shakes',
    price: 90,
    description: 'Caramelized butterscotch milkshake with crunchy praline notes.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },
  {
    name: "Shah's Awab Shake",
    categoryName: 'Shakes',
    price: 100,
    description: 'Royal house-special milkshake crafted with rich dry-fruit flavours.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 10,
  },
  {
    name: 'Kit-Kat Shake',
    categoryName: 'Shakes',
    price: 100,
    description: 'Thick chocolate milkshake blended with crunchy Kit-Kat wafers.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isPopular: true,
    preparationTime: 8,
  },
  {
    name: 'Special Shake',
    categoryName: 'Shakes',
    price: 110,
    description: 'Venzo signature indulgent shake topped with whipped cream.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    preparationTime: 10,
  },
  {
    name: 'Mango Shake',
    categoryName: 'Shakes',
    price: 90,
    description: 'Luscious ripe mango milkshake blended smooth and chilled.',
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 8,
  },

  // Burgers (All Burgers Include Cheese)
  {
    name: 'Veg Cheese Burger',
    categoryName: 'Burgers',
    price: 80,
    description: 'Crispy veg patty with melted cheese, fresh lettuce, and burger sauce.',
    image: 'https://images.unsplash.com/photo-1680803225745-bcfe72a2604c?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 12,
  },
  {
    name: 'Paneer Burger',
    categoryName: 'Burgers',
    price: 90,
    description: 'Spiced paneer patty topped with cheese slice and crisp veggies.',
    image: 'https://plus.unsplash.com/premium_photo-1675252369719-dd52bc69c3df?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 14,
  },
  {
    name: 'Chipotle Burger',
    categoryName: 'Burgers',
    price: 100,
    description: 'Smoky chipotle sauce, melted cheese, and crispy patty in a toasted bun.',
    image: 'https://images.unsplash.com/photo-1680803225745-bcfe72a2604c?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 14,
  },
  {
    name: 'Punjabi Tikki Cheese Burger',
    categoryName: 'Burgers',
    price: 100,
    description: 'Bold Punjabi-spiced aloo tikki patty layered with melted cheese.',
    image: 'https://plus.unsplash.com/premium_photo-1675252369719-dd52bc69c3df?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    preparationTime: 14,
  },
  {
    name: 'Special King Burger',
    categoryName: 'Burgers',
    price: 120,
    description: 'Double-decker king-size cheesy burger with signature house sauces.',
    image: 'https://images.unsplash.com/photo-1680803225745-bcfe72a2604c?auto=format&fit=crop&w=600&q=80',
    isVegetarian: true,
    isFeatured: true,
    isPopular: true,
    preparationTime: 15,
  },
];

async function resetMenu() {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/venzo_cafe';
  await mongoose.connect(mongoURI);
  console.log('Connected to MongoDB:', mongoURI);

  const deletedItems = await MenuItem.deleteMany({});
  const deletedCats = await Category.deleteMany({});
  console.log(`Removed ${deletedCats.deletedCount} old categories and ${deletedItems.deletedCount} old menu items.`);

  const categoryMap = {};
  for (const cat of CATEGORIES) {
    const created = await Category.create({
      ...cat,
      isActive: true,
    });
    categoryMap[created.name] = created._id;
  }
  console.log(`Inserted ${Object.keys(categoryMap).length} categories.`);

  let itemCount = 0;
  for (const item of MENU_ITEMS) {
    const categoryId = categoryMap[item.categoryName];
    if (!categoryId) {
      throw new Error(`Missing category for item: ${item.name}`);
    }
    await MenuItem.create({
      name: item.name,
      category: categoryId,
      description: item.description,
      image: item.image,
      price: item.price,
      isAvailable: true,
      stockQuantity: 100,
      preparationTime: item.preparationTime || 12,
      isFeatured: Boolean(item.isFeatured),
      isPopular: Boolean(item.isPopular),
      isVegetarian: item.isVegetarian !== false,
    });
    itemCount += 1;
  }
  console.log(`Inserted ${itemCount} menu items.`);

  await mongoose.disconnect();
  console.log('Done.');
}

resetMenu().catch((err) => {
  console.error('Error resetting menu:', err);
  process.exit(1);
});
