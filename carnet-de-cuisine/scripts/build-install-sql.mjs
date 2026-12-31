// Assemble les migrations en un seul fichier à coller dans l'éditeur SQL de Supabase.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const dir = new URL('../supabase/migrations/', import.meta.url)
const parts = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8').trimEnd())
writeFileSync(new URL('../supabase/install.sql', import.meta.url),
  '-- FICHIER GÉNÉRÉ par « npm run sql » à partir de supabase/migrations — ne pas modifier à la main.\n' +
  '-- À exécuter UNE seule fois sur un projet Supabase neuf.\nbegin;\n\n' + parts.join('\n\n') + '\n\ncommit;\n')
console.log('supabase/install.sql mis à jour')
