const mongoose = require('mongoose');
const Statute = require('./models/Statute');

mongoose.connect('mongodb+srv://noman_admin:CaseLens123@cluster0.mqvlamf.mongodb.net/case_lens_ai', { serverSelectionTimeoutMS: 10000 })
  .then(() => Statute.find({}).lean())
  .then(statutes => {
    console.log('Total statutes:', statutes.length);
    statutes.forEach(s => console.log(s.sectionNumber, '|', s.title, '|', s.actName));
    // Check for specific sections
    const murderSections = statutes.filter(s => s.sectionNumber && (s.sectionNumber.includes('300') || s.sectionNumber.includes('302') || s.sectionNumber.includes('299')));
    console.log('\\nRelevant murder sections:', murderSections.length);
    murderSections.forEach(s => console.log(s.sectionNumber, '|', s.title));
    mongoose.disconnect();
  })
  .catch(err => console.error('Error:', err));