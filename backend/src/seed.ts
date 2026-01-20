import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Check if admin user exists
  const existingAdmin = await prisma.user.findUnique({
    where: { username: 'Admin' }
  });

  if (existingAdmin) {
    console.log('✅ Admin user already exists');
  } else {
    // Create admin user with hashed password
    const hashedPassword = await bcrypt.hash('admin@123', 12);
    
    const admin = await prisma.user.create({
      data: {
        username: 'Admin',
        passwordHash: hashedPassword,
        role: 'admin'
      }
    });

    console.log('✅ Admin user created:', admin.username);
  }

  // Create sample data if database is empty
  const townCount = await prisma.town.count();
  
  if (townCount === 0) {
    console.log('📍 Creating sample town...');
    
    await prisma.town.create({
      data: {
        name: 'Sample Town',
        status: 'ACTIVE'
      }
    });

    console.log('✅ Sample town created');
  }

  console.log('🎉 Database seeding complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
