require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const crypto = require('crypto');

const User = require('../models/User');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');
const CustomizationGroup = require('../models/CustomizationGroup');
const Table = require('../models/Table');
const Ingredient = require('../models/Ingredient');
const Recipe = require('../models/Recipe');
const LoyaltyAccount = require('../models/LoyaltyAccount');
const Offer = require('../models/Offer');
const CafeSetting = require('../models/CafeSetting');
const Review = require('../models/Review');

const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

const seedDatabase = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/venzo_cafe';
    await mongoose.connect(mongoURI);
    console.log('[Seed] Connected to MongoDB for seeding');

    // 1. Cafe Settings
    let setting = await CafeSetting.findOne();
    if (!setting) {
      setting = await CafeSetting.create({
        cafeName: 'VENZO CAFE',
        tagline: 'Pouring daily joy in every cup.',
        phone: '+91 98765 43210',
        email: 'hello@venzocafe.com',
        address: 'Plot 42, Heritage Boulevard, Coffee District, Metro City',
        openingHours: {
          weekdays: '08:00 AM – 11:00 PM',
          weekends: '08:00 AM – 11:30 PM',
        },
        socialLinks: {
          instagram: 'https://instagram.com/venzocafe',
          facebook: 'https://facebook.com/venzocafe',
          twitter: 'https://twitter.com/venzocafe',
        },
        bookingFeeDefault: 0,
        pointsPerRupee: 0.1,
        loyaltyTiers: { silver: 500, gold: 1500, platinum: 3000 },
        recommendationStrategies: {
          popularity: true,
          timeOfDay: true,
          frequentlyBoughtTogether: true,
          categoryBased: true,
        },
      });
      console.log('✔ Cafe Settings created');
    }

    // 2. Default Users
    let adminUser = await User.findOne({ email: 'admin@venzocafe.com' });
    if (!adminUser) {
      adminUser = await User.create({
        fullName: 'Venzo General Manager',
        email: 'admin@venzocafe.com',
        mobileNumber: '9876543210',
        password: 'adminpassword123',
        role: 'admin',
        accountStatus: 'active',
      });
      console.log('✔ Admin user created: admin@venzocafe.com / adminpassword123');
    }

    let staffUser = await User.findOne({ email: 'staff@venzocafe.com' });
    if (!staffUser) {
      staffUser = await User.create({
        fullName: 'Lead Barista & Kitchen Chef',
        email: 'staff@venzocafe.com',
        mobileNumber: '9876543211',
        password: 'staffpassword123',
        role: 'staff',
        accountStatus: 'active',
      });
      console.log('✔ Staff user created: staff@venzocafe.com / staffpassword123');
    }

    let customerUser = await User.findOne({ email: 'customer@venzocafe.com' });
    if (!customerUser) {
      customerUser = await User.create({
        fullName: 'Aarav Sharma',
        email: 'customer@venzocafe.com',
        mobileNumber: '9876543212',
        password: 'customerpassword123',
        role: 'customer',
        accountStatus: 'active',
      });
      await LoyaltyAccount.create({
        user: customerUser._id,
        pointsBalance: 120,
        lifetimePointsEarned: 350,
        tier: 'Bronze',
      });
      console.log('✔ Customer user created: customer@venzocafe.com / customerpassword123');
    }

    // 3. Customization Groups
    const custGroupsData = [
      {
        name: 'Beverage Size',
        description: 'Select your preferred cup size',
        isRequired: true,
        minSelect: 1,
        maxSelect: 1,
        options: [
          { name: 'Regular (240ml)', priceDelta: 0, isDefault: true },
          { name: 'Medium (350ml)', priceDelta: 30, isDefault: false },
          { name: 'Large (480ml)', priceDelta: 60, isDefault: false },
        ],
      },
      {
        name: 'Temperature & Style',
        description: 'Brew temperature',
        isRequired: false,
        minSelect: 0,
        maxSelect: 1,
        options: [
          { name: 'Hot Brew', priceDelta: 0, isDefault: true },
          { name: 'Over Ice (Chilled)', priceDelta: 20, isDefault: false },
        ],
      },
      {
        name: 'Milk Preference',
        description: 'Craft your coffee with dairy or plant-based choices',
        isRequired: false,
        minSelect: 0,
        maxSelect: 1,
        options: [
          { name: 'Whole Dairy Milk', priceDelta: 0, isDefault: true },
          { name: 'Almond Milk', priceDelta: 40, isDefault: false },
          { name: 'Oat Milk', priceDelta: 45, isDefault: false },
          { name: 'Soy Milk', priceDelta: 35, isDefault: false },
        ],
      },
      {
        name: 'Sugar & Sweetness',
        description: 'Customize sweet balance',
        isRequired: false,
        minSelect: 0,
        maxSelect: 1,
        options: [
          { name: 'No Sugar', priceDelta: 0, isDefault: false },
          { name: 'Less Sweet (1 Cube)', priceDelta: 0, isDefault: false },
          { name: 'Standard Sweet', priceDelta: 0, isDefault: true },
          { name: 'Extra Sweet (Brown Sugar)', priceDelta: 0, isDefault: false },
        ],
      },
      {
        name: 'Barista Add-ons',
        description: 'Extra indulgence',
        isRequired: false,
        minSelect: 0,
        maxSelect: 3,
        options: [
          { name: 'Extra Espresso Shot', priceDelta: 35 },
          { name: 'Artisan Vanilla Syrup', priceDelta: 30 },
          { name: 'Salted Caramel Drizzle', priceDelta: 30 },
          { name: 'Whipped Cream Cloud', priceDelta: 25 },
        ],
      },
      {
        name: 'Food Add-ons',
        description: 'Savory additions',
        isRequired: false,
        minSelect: 0,
        maxSelect: 2,
        options: [
          { name: 'Extra Mozzarella Cheese', priceDelta: 40 },
          { name: 'Jalapenos & Green Olives', priceDelta: 30 },
          { name: 'Garlic Herb Dip', priceDelta: 25 },
        ],
      },
    ];

    const groupMap = {};
    for (const g of custGroupsData) {
      let existing = await CustomizationGroup.findOne({ name: g.name });
      if (!existing) {
        existing = await CustomizationGroup.create(g);
      }
      groupMap[g.name] = existing._id;
    }
    console.log('✔ Customization groups verified');

    // 4. Categories (Exact 12 categories from prompt)
    const categoriesData = [
      {
        name: 'Hot Coffee',
        displayOrder: 1,
        description: 'Handcrafted espresso brewed fresh from single-origin Arabica beans.',
        image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Cold Coffee',
        displayOrder: 2,
        description: 'Refreshing chilled coffees, iced lattes and creamy blended frappuccinos.',
        image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Tea',
        displayOrder: 3,
        description: 'Aromatic whole-leaf teas, authentic spiced chai and herbal blends.',
        image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Milkshakes',
        displayOrder: 4,
        description: 'Thick, luscious gourmet milkshakes prepared with premium gelato.',
        image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Pizza',
        displayOrder: 5,
        description: 'Crisp stone-baked artisanal pizzas with pure mozzarella and fresh herbs.',
        image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Burgers',
        displayOrder: 6,
        description: 'Gourmet toasted brioche burgers loaded with melted cheese and fresh crisp lettuce.',
        image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Sandwiches',
        displayOrder: 7,
        description: 'Grilled panini and clubhouse sandwiches layered with delicious fillings.',
        image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Pasta',
        displayOrder: 8,
        description: 'Authentic penne and spaghetti tossed in creamy Alfredo and spicy Arbiatta sauces.',
        image: 'https://images.unsplash.com/photo-1621996346565-e3d5d6281292?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Snacks',
        displayOrder: 9,
        description: 'Crunchy golden french fries, cheesy garlic bread, and crispy nuggets.',
        image: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Desserts',
        displayOrder: 10,
        description: 'Warm fudge brownies, velvety mousses and artisanal ice cream scoops.',
        image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Cakes',
        displayOrder: 11,
        description: 'Delicate slices of tiramisu, rich chocolate ganache and cheesecakes.',
        image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
      },
      {
        name: 'Special Combos',
        displayOrder: 12,
        description: 'Curated cafe combos pairing your favorite coffee with sides and snacks.',
        image: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80',
      },
    ];

    const categoryMap = {};
    for (const c of categoriesData) {
      let existing = await Category.findOne({ name: c.name });
      if (!existing) {
        existing = await Category.create(c);
      }
      categoryMap[c.name] = existing._id;
    }
    console.log('✔ All 12 Categories created/verified');

    // 5. Menu Items (Exact items and prices from prompt)
    const menuItemsData = [
      // HOT COFFEE
      {
        name: 'Espresso',
        category: categoryMap['Hot Coffee'],
        price: 80,
        description: 'Intense and aromatic single shot of concentrated Arabica espresso with rich golden crema.',
        image: 'https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 5,
        customizationGroups: [groupMap['Sugar & Sweetness'], groupMap['Barista Add-ons']],
      },
      {
        name: 'Cappuccino',
        category: categoryMap['Hot Coffee'],
        price: 120,
        description: 'Classic equal parts espresso, velvety steamed milk, and a dense layer of micro-foam dusted with cocoa.',
        image: 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 7,
        customizationGroups: [
          groupMap['Beverage Size'],
          groupMap['Milk Preference'],
          groupMap['Sugar & Sweetness'],
          groupMap['Barista Add-ons'],
        ],
      },
      {
        name: 'Cafe Latte',
        category: categoryMap['Hot Coffee'],
        price: 130,
        description: 'Smooth double espresso combined with silky steamed milk and delicate barista latte art.',
        image: 'https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 8,
        customizationGroups: [
          groupMap['Beverage Size'],
          groupMap['Milk Preference'],
          groupMap['Sugar & Sweetness'],
          groupMap['Barista Add-ons'],
        ],
      },
      {
        name: 'Americano',
        category: categoryMap['Hot Coffee'],
        price: 100,
        description: 'Bold double shot of espresso diluted with piping hot filtered spring water for a crisp taste.',
        image: 'https://images.unsplash.com/photo-1551030173-122aabc4489c?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 5,
        customizationGroups: [groupMap['Beverage Size'], groupMap['Sugar & Sweetness']],
      },
      {
        name: 'Mocha',
        category: categoryMap['Hot Coffee'],
        price: 150,
        description: 'Rich dark Belgian cocoa melted with espresso and steamed milk, capped with light whipped cream.',
        image: 'https://images.unsplash.com/photo-1578314675249-a6910f80cc4e?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 10,
        customizationGroups: [
          groupMap['Beverage Size'],
          groupMap['Milk Preference'],
          groupMap['Sugar & Sweetness'],
          groupMap['Barista Add-ons'],
        ],
      },

      // COLD COFFEE
      {
        name: 'Cold Coffee',
        category: categoryMap['Cold Coffee'],
        price: 130,
        description: 'Classic Indian cafe style chilled coffee blended with creamy milk and dark roast espresso.',
        image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 7,
        customizationGroups: [
          groupMap['Beverage Size'],
          groupMap['Milk Preference'],
          groupMap['Sugar & Sweetness'],
          groupMap['Barista Add-ons'],
        ],
      },
      {
        name: 'Iced Latte',
        category: categoryMap['Cold Coffee'],
        price: 140,
        description: 'Fresh espresso poured gently over cold milk and clear ice cubes for a refreshing layering.',
        image: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 6,
        customizationGroups: [
          groupMap['Beverage Size'],
          groupMap['Milk Preference'],
          groupMap['Sugar & Sweetness'],
          groupMap['Barista Add-ons'],
        ],
      },
      {
        name: 'Chocolate Frappuccino',
        category: categoryMap['Cold Coffee'],
        price: 160,
        description: 'Thick iced blended espresso drink infused with dark chocolate sauce and whipped cream crown.',
        image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 9,
        customizationGroups: [groupMap['Beverage Size'], groupMap['Barista Add-ons']],
      },
      {
        name: 'Iced Mocha',
        category: categoryMap['Cold Coffee'],
        price: 170,
        description: 'Cold espresso, artisan chocolate ganache and cold milk served over ice with cocoa flakes.',
        image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 8,
        customizationGroups: [groupMap['Beverage Size'], groupMap['Milk Preference']],
      },

      // TEA
      {
        name: 'Masala Tea',
        category: categoryMap['Tea'],
        price: 40,
        description: 'Slow-simmered Assam black tea leaves brewed with crushed ginger, cardamom, clove and whole milk.',
        image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 6,
        customizationGroups: [groupMap['Sugar & Sweetness']],
      },
      {
        name: 'Green Tea',
        category: categoryMap['Tea'],
        price: 60,
        description: 'Delicate Darjeeling organic green tea steeped with subtle grassy undertones and antioxidants.',
        image: 'https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 5,
        customizationGroups: [groupMap['Sugar & Sweetness']],
      },
      {
        name: 'Lemon Tea',
        category: categoryMap['Tea'],
        price: 50,
        description: 'Invigorating black tea infused with freshly squeezed yellow lemon juice and wildflower honey.',
        image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 5,
        customizationGroups: [groupMap['Sugar & Sweetness']],
      },

      // MILKSHAKES
      {
        name: 'Chocolate Milkshake',
        category: categoryMap['Milkshakes'],
        price: 120,
        description: 'Decadent chilled shake blended with Dutch chocolate ice cream and drizzled Hershey syrup.',
        image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 7,
        customizationGroups: [groupMap['Beverage Size'], groupMap['Barista Add-ons']],
      },
      {
        name: 'Vanilla Milkshake',
        category: categoryMap['Milkshakes'],
        price: 110,
        description: 'Velvety smooth shake made with Madagascar vanilla bean ice cream and farm fresh milk.',
        image: 'https://images.unsplash.com/photo-1553787499-6f9133860278?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 7,
        customizationGroups: [groupMap['Beverage Size']],
      },
      {
        name: 'Strawberry Milkshake',
        category: categoryMap['Milkshakes'],
        price: 130,
        description: 'Luscious pink shake blended with real strawberry compote and topped with strawberry glaze.',
        image: 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 7,
        customizationGroups: [groupMap['Beverage Size']],
      },

      // PIZZA
      {
        name: 'Margherita Pizza',
        category: categoryMap['Pizza'],
        price: 180,
        description: 'Stone-crust base topped with Italian San Marzano tomato sauce, fresh mozzarella, and aromatic basil.',
        image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 18,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Farmhouse Pizza',
        category: categoryMap['Pizza'],
        price: 240,
        description: 'Hearty pizza loaded with crisp capsicum, golden sweet corn, button mushrooms, red onions, and cheese.',
        image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 20,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Cheese Pizza',
        category: categoryMap['Pizza'],
        price: 200,
        description: 'Double layer of melted mozzarella and sharp cheddar cheese on a golden crispy crust.',
        image: 'https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 18,
        customizationGroups: [groupMap['Food Add-ons']],
      },

      // BURGERS
      {
        name: 'Veg Burger',
        category: categoryMap['Burgers'],
        price: 100,
        description: 'Crisp seasoned vegetable patty, fresh tomato slices, iceberg lettuce and signature Venzo sauce.',
        image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 12,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Cheese Burger',
        category: categoryMap['Burgers'],
        price: 130,
        description: 'Crispy herb patty nestled with a thick slice of melted English cheddar, pickles and creamy mayo.',
        image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 14,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Double Cheese Burger',
        category: categoryMap['Burgers'],
        price: 160,
        description: 'Two golden patties stacked with double melted cheese, grilled caramelized onions and special BBQ spread.',
        image: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 16,
        customizationGroups: [groupMap['Food Add-ons']],
      },

      // SANDWICHES
      {
        name: 'Grilled Sandwich',
        category: categoryMap['Sandwiches'],
        price: 100,
        description: 'Golden grilled sandwich stuffed with finely diced vegetables, green chutney, and chat spices.',
        image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 10,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Cheese Sandwich',
        category: categoryMap['Sandwiches'],
        price: 120,
        description: 'Crispy buttered toast overflowing with molten mozzarella cheese and cracked black pepper.',
        image: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 10,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Veg Club Sandwich',
        category: categoryMap['Sandwiches'],
        price: 150,
        description: 'Triple-decker sandwich layered with cucumber, tomato, potato masala, cheese, and spicy mint mayo.',
        image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 14,
        customizationGroups: [groupMap['Food Add-ons']],
      },

      // SNACKS
      {
        name: 'French Fries',
        category: categoryMap['Snacks'],
        price: 90,
        description: 'Hot, crispy golden potato fries tossed in sea salt and served with tangy dipping sauce.',
        image: 'https://images.unsplash.com/photo-1576107232684-1279f3908594?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: false,
        preparationTime: 8,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Garlic Bread',
        category: categoryMap['Snacks'],
        price: 110,
        description: 'Toasted baguette slices infused with roasted garlic butter, parsley, and melted cheese pull.',
        image: 'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 10,
        customizationGroups: [groupMap['Food Add-ons']],
      },
      {
        name: 'Veg Nuggets',
        category: categoryMap['Snacks'],
        price: 100,
        description: 'Crunchy crumb-coated vegetable bites packed with mashed peas, corn, and potatoes.',
        image: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 10,
        customizationGroups: [groupMap['Food Add-ons']],
      },

      // DESSERTS
      {
        name: 'Chocolate Brownie',
        category: categoryMap['Desserts'],
        price: 100,
        description: 'Warm, gooey walnut chocolate brownie served with a drizzle of hot chocolate fudge.',
        image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
        isFeatured: true,
        preparationTime: 5,
        customizationGroups: [groupMap['Barista Add-ons']],
      },
      {
        name: 'Chocolate Mousse',
        category: categoryMap['Desserts'],
        price: 120,
        description: 'Silky, airy dark chocolate mousse topped with chocolate shavings and mint sprig.',
        image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 5,
        customizationGroups: [],
      },
      {
        name: 'Ice Cream',
        category: categoryMap['Desserts'],
        price: 80,
        description: 'Two generous scoops of gourmet ice cream in your choice of Belgian Chocolate or Rich Vanilla.',
        image: 'https://images.unsplash.com/photo-1501443762994-82bd5dace89a?auto=format&fit=crop&w=600&q=80',
        isAvailable: true,
        isVegetarian: true,
        isPopular: false,
        isFeatured: false,
        preparationTime: 4,
        customizationGroups: [groupMap['Barista Add-ons']],
      },
    ];

    const menuItemMap = {};
    for (const item of menuItemsData) {
      let existing = await MenuItem.findOne({ name: item.name });
      if (!existing) {
        existing = await MenuItem.create(item);
      }
      menuItemMap[item.name] = existing._id;
    }
    console.log('✔ All Sample Menu Items created/verified');

    // 6. Ingredients
    const ingredientsData = [
      { name: 'Arabica Coffee Beans', unit: 'g', currentStock: 15000, minStockAlert: 2000, costPerUnit: 1.2 },
      { name: 'Whole Dairy Milk', unit: 'ml', currentStock: 40000, minStockAlert: 5000, costPerUnit: 0.08 },
      { name: 'Oat Milk', unit: 'ml', currentStock: 10000, minStockAlert: 2000, costPerUnit: 0.25 },
      { name: 'Brown Sugar', unit: 'g', currentStock: 25000, minStockAlert: 3000, costPerUnit: 0.06 },
      { name: 'Dark Chocolate Cocoa', unit: 'g', currentStock: 12000, minStockAlert: 1500, costPerUnit: 0.8 },
      { name: 'Mozzarella Cheese', unit: 'g', currentStock: 18000, minStockAlert: 2500, costPerUnit: 0.6 },
      { name: 'Artisan Pizza Dough', unit: 'pcs', currentStock: 120, minStockAlert: 20, costPerUnit: 25 },
      { name: 'Brioche Burger Buns', unit: 'pcs', currentStock: 150, minStockAlert: 25, costPerUnit: 15 },
      { name: 'Crispy Veg Patty', unit: 'pcs', currentStock: 140, minStockAlert: 20, costPerUnit: 22 },
      { name: 'Jumbo Sandwich Bread', unit: 'slices', currentStock: 300, minStockAlert: 40, costPerUnit: 3 },
      { name: 'Garlic Herb Butter', unit: 'g', currentStock: 8000, minStockAlert: 1000, costPerUnit: 0.5 },
      { name: 'Potato Fries Strips', unit: 'g', currentStock: 30000, minStockAlert: 4000, costPerUnit: 0.15 },
      { name: 'Assam Tea Leaves', unit: 'g', currentStock: 8000, minStockAlert: 1000, costPerUnit: 0.4 },
    ];

    const ingredientMap = {};
    for (const ing of ingredientsData) {
      let existing = await Ingredient.findOne({ name: ing.name });
      if (!existing) {
        existing = await Ingredient.create(ing);
      }
      ingredientMap[ing.name] = existing._id;
    }
    console.log('✔ Ingredients verified');

    // 7. Sample Recipes for Stock Auto-Deduction
    const recipesData = [
      {
        menuItem: menuItemMap['Cappuccino'],
        ingredients: [
          { ingredient: ingredientMap['Arabica Coffee Beans'], quantityRequired: 18 },
          { ingredient: ingredientMap['Whole Dairy Milk'], quantityRequired: 150 },
          { ingredient: ingredientMap['Brown Sugar'], quantityRequired: 8 },
        ],
      },
      {
        menuItem: menuItemMap['Cafe Latte'],
        ingredients: [
          { ingredient: ingredientMap['Arabica Coffee Beans'], quantityRequired: 18 },
          { ingredient: ingredientMap['Whole Dairy Milk'], quantityRequired: 220 },
        ],
      },
      {
        menuItem: menuItemMap['Espresso'],
        ingredients: [
          { ingredient: ingredientMap['Arabica Coffee Beans'], quantityRequired: 18 },
        ],
      },
      {
        menuItem: menuItemMap['Margherita Pizza'],
        ingredients: [
          { ingredient: ingredientMap['Artisan Pizza Dough'], quantityRequired: 1 },
          { ingredient: ingredientMap['Mozzarella Cheese'], quantityRequired: 120 },
        ],
      },
      {
        menuItem: menuItemMap['French Fries'],
        ingredients: [
          { ingredient: ingredientMap['Potato Fries Strips'], quantityRequired: 180 },
        ],
      },
      {
        menuItem: menuItemMap['Garlic Bread'],
        ingredients: [
          { ingredient: ingredientMap['Jumbo Sandwich Bread'], quantityRequired: 4 },
          { ingredient: ingredientMap['Garlic Herb Butter'], quantityRequired: 40 },
          { ingredient: ingredientMap['Mozzarella Cheese'], quantityRequired: 60 },
        ],
      },
    ];

    for (const r of recipesData) {
      if (r.menuItem) {
        let existing = await Recipe.findOne({ menuItem: r.menuItem });
        if (!existing) {
          await Recipe.create(r);
        }
      }
    }
    console.log('✔ Recipes verified');

    // 8. Tables & QR Codes (T-01 to T-10)
    const tablesData = [
      { tableNumber: 'T-01', capacity: 2, location: 'Window View' },
      { tableNumber: 'T-02', capacity: 2, location: 'Window View' },
      { tableNumber: 'T-03', capacity: 4, location: 'Main Hall' },
      { tableNumber: 'T-04', capacity: 4, location: 'Main Hall' },
      { tableNumber: 'T-05', capacity: 6, location: 'Main Hall' },
      { tableNumber: 'T-06', capacity: 4, location: 'Balcony Garden' },
      { tableNumber: 'T-07', capacity: 4, location: 'Balcony Garden' },
      { tableNumber: 'T-08', capacity: 8, location: 'Private Lounge' },
      { tableNumber: 'T-09', capacity: 2, location: 'Espresso Bar' },
      { tableNumber: 'T-10', capacity: 2, location: 'Espresso Bar' },
    ];

    for (const t of tablesData) {
      let existing = await Table.findOne({ tableNumber: t.tableNumber });
      if (!existing) {
        const qrCodeToken = 'vnz_' + crypto.randomBytes(8).toString('hex');
        const qrCodeDataUrl = await QRCode.toDataURL(
          `${clientUrl}/order?tableToken=${qrCodeToken}`,
          {
            width: 320,
            margin: 2,
            color: { dark: '#23120A', light: '#FFFDF9' },
          }
        );
        await Table.create({
          ...t,
          qrCodeToken,
          qrCodeDataUrl,
          status: 'Available',
          isActive: true,
        });
      }
    }
    console.log('✔ Tables T-01 through T-10 with QR verified');

    // 9. Offers & VENZO HAPPY HOURS
    const offersData = [
      {
        code: 'HAPPYHOUR',
        title: 'VENZO HAPPY HOURS (15% OFF)',
        description: 'Special 15% discount across all handcrafted coffees between 2 PM and 5 PM.',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        minOrderValue: 150,
        maxDiscountAmount: 150,
        isHappyHour: true,
        dailyStartTime: '14:00',
        dailyEndTime: '17:00',
        isActive: true,
      },
      {
        code: 'WELCOMEJOY',
        title: 'Welcome Joy Coupon',
        description: 'Enjoy ₹50 flat discount on your cafe order above ₹200.',
        discountType: 'FIXED',
        discountValue: 50,
        minOrderValue: 200,
        isHappyHour: false,
        isActive: true,
      },
      {
        code: 'VENZO20',
        title: 'Venzo Weekend Feast',
        description: 'Get 20% off on all items for orders above ₹400.',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minOrderValue: 400,
        maxDiscountAmount: 300,
        isHappyHour: false,
        isActive: true,
      },
    ];

    for (const off of offersData) {
      let existing = await Offer.findOne({ code: off.code });
      if (!existing) {
        await Offer.create(off);
      }
    }
    console.log('✔ Promotional offers verified');

    // 10. Sample Public Customer Reviews
    const reviewsData = [
      {
        customer: customerUser._id,
        customerName: 'Aarav Sharma',
        rating: 5,
        comment: 'The Cappuccino here is unmatched! Perfectly foamed milk with single-origin notes. The table booking was completely seamless.',
        isApproved: true,
      },
      {
        customer: customerUser._id,
        customerName: 'Priya Iyer',
        rating: 5,
        comment: 'Warm gold ambiance, fast QR ordering at table, and the chocolate brownie was heavenly. VENZO CAFE is our favorite spot now!',
        isApproved: true,
      },
      {
        customer: customerUser._id,
        customerName: 'Rohan Mehra',
        rating: 5,
        comment: 'Loved the Farmhouse Pizza and iced hazelnut latte. The pay-at-counter experience was swift and courteous.',
        isApproved: true,
      },
    ];

    const reviewCount = await Review.countDocuments();
    if (reviewCount === 0) {
      await Review.insertMany(reviewsData);
      console.log('✔ Sample customer reviews created');
    }

    console.log('==============================================');
    console.log('🎉 VENZO CAFE DATABASE SEED COMPLETED SAFELY');
    console.log('==============================================');
    process.exit(0);
  } catch (err) {
    console.error('[Seed Error]:', err);
    process.exit(1);
  }
};

seedDatabase();
