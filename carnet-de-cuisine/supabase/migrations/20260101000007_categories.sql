-- MON CARNET DE CUISINE — 7/7 : rubriques et sous-catégories de départ
-- Identifiants dérivés du nom : identiques d'une installation à l'autre, ce qui facilite les restaurations.
with src (rubrique, pos, enfants) as (values
  ('Entrées', 0, array['Salades', 'Soupes et veloutés', 'Entrées froides', 'Entrées chaudes', 'Verrines', 'Feuilletés', 'Apéritifs', 'Entrées festives']),
  ('Plats', 1, array['Viandes', 'Poissons et fruits de mer', 'Poulet et volailles', 'Pâtes et riz', 'Gratins', 'Lasagnes', 'Tartes et quiches', 'Plats mijotés', 'Plats végétariens', 'Accompagnements', 'Plats familiaux']),
  ('Desserts', 2, array['Gâteaux', 'Tartes', 'Entremets', 'Mousses et crèmes', 'Desserts au chocolat', 'Desserts fruités', 'Cheesecakes', 'Desserts individuels', 'Desserts glacés', 'Desserts traditionnels']),
  ('Sucré et pâtisserie', 3, array['Biscuits', 'Cookies', 'Brioches', 'Viennoiseries', 'Crêpes et pancakes', 'Confiseries', 'Confitures', 'Recettes de fêtes']),
  ('Salé', 4, array['Apéritifs salés', 'Cakes salés', 'Feuilletés', 'Tartes salées', 'Plats rapides', 'Snacks maison']),
  ('Boulangerie', 5, array['Pains', 'Pains spéciaux', 'Pizzas', 'Pâtes à pain', 'Focaccias']),
  ('Autres', 6, array['Sauces et condiments', 'Marinades', 'Recettes express', 'Recettes économiques', 'Recettes pour recevoir', 'Recettes de saison', 'Recettes du quotidien'])
), parents as (
  insert into public.categories (id, name, position) select md5(rubrique)::uuid, rubrique, pos from src returning id
)
insert into public.categories (id, parent_id, name, position)
select md5(rubrique || '/' || e.nom)::uuid, md5(rubrique)::uuid, e.nom, e.o
from src, unnest(enfants) with ordinality as e(nom, o);
