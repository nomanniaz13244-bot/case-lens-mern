const fs = require('fs');
const lines = fs.readFileSync('./controllers/aiController.js', 'utf8').split('\n');
console.log('Total lines:', lines.length);
console.log('Line 1162:', lines[1161] ? lines[1161].substring(0, 100) : 'undefined');
console.log('Last line:', lines[lines.length - 1] ? lines[lines.length - 1].substring(0, 100) : 'undefined');
console.log('Line 1162 ends with semi-colon:', lines[1161] && lines[1161].trim().endsWith(';'));