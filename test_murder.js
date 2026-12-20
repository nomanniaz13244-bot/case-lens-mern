// Test script for murder query
require('./models/Statute');
require('./models/LegalCase');

const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://noman_admin:CaseLens123@cluster0.mqvlamf.mongodb.net/case_lens_ai';

mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 })
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('DB connection error:', err));

const Statute = mongoose.model('Statute');
const LegalCase = mongoose.model('LegalCase');

async function testMurderQuery() {
  // Test 1: What statutes does "murder" search return?
  console.log('\n=== Test 1: Statute search for "murder" ===');
  const statutes = await Statute.find({
    $or: [
      { sectionNumber: new RegExp('^murder$', 'i') },
      { actName: new RegExp('^murder$', 'i') },
      { title: new RegExp('^murder$', 'i') },
      { sectionText: new RegExp('murder', 'i') },
      { keywords: new RegExp('murder', 'i') },
    ],
  }).limit(5).lean();
  console.log('Statutes found:', statutes.length);
  statutes.forEach(s => console.log(' -', s.sectionNumber, '|', s.title));

  // Test 2: What cases does "murder" return?
  console.log('\n=== Test 2: LegalCase search for "murder" ===');
  const cases = await LegalCase.find({
    $or: [
      { caseTitle: new RegExp('murder', 'i') },
      { summary: new RegExp('murder', 'i') },
      { facts: new RegExp('murder', 'i') },
      { legalLaws: new RegExp('murder', 'i') },
    ],
  }).limit(3).lean();
  console.log('Cases found:', cases.length);
  cases.forEach(c => console.log(' -', c.caseTitle, '|', c.citation));

  mongoose.disconnect();
}

testMurderQuery();