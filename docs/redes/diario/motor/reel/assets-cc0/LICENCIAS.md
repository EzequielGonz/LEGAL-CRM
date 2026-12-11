# Recursos 3D CC0 del motor de reels

Todos los modelos y cielos de esta carpeta son de **Poly Haven** (https://polyhaven.com) y tienen licencia **CC0 1.0 (dominio público)**: se pueden usar, modificar y publicar sin pago ni atribución obligatoria. Se anotan igual, por orden.

- Licencia: https://polyhaven.com/license (CC0 1.0 Universal, https://creativecommons.org/publicdomain/zero/1.0/)
- Bajados el 11/12/2026 con la API pública (`https://api.polyhaven.com/files/<id>`), versión 1k.
- Cambio hecho por el motor: las texturas se achicaron a 512 px y se pasaron a JPEG para que pesen poco; el `.gltf` apunta a los JPEG. La geometría no se tocó.
- Los HDRI (1k, `.hdr`) se usan solo como luz de entorno y reflejos, no como fondo.

| Tipo | Recurso | Fuente |
|---|---|---|
| modelo | `wooden_bookshelf_worn` | https://polyhaven.com/a/wooden_bookshelf_worn |
| modelo | `book_encyclopedia_set_01` | https://polyhaven.com/a/book_encyclopedia_set_01 |
| modelo | `desk_lamp_arm_01` | https://polyhaven.com/a/desk_lamp_arm_01 |
| modelo | `ArmChair_01` | https://polyhaven.com/a/ArmChair_01 |
| modelo | `metal_office_desk` | https://polyhaven.com/a/metal_office_desk |
| modelo | `WoodenTable_02` | https://polyhaven.com/a/WoodenTable_02 |
| modelo | `hanging_picture_frame_01` | https://polyhaven.com/a/hanging_picture_frame_01 |
| modelo | `potted_plant_02` | https://polyhaven.com/a/potted_plant_02 |
| modelo | `classic_laptop` | https://polyhaven.com/a/classic_laptop |
| modelo | `sofa_02` | https://polyhaven.com/a/sofa_02 |
| modelo | `coffee_table_round_01` | https://polyhaven.com/a/coffee_table_round_01 |
| modelo | `standing_picture_frame_01` | https://polyhaven.com/a/standing_picture_frame_01 |
| modelo | `ceramic_vase_01` | https://polyhaven.com/a/ceramic_vase_01 |
| modelo | `Shelf_01` | https://polyhaven.com/a/Shelf_01 |
| modelo | `painted_wooden_cabinet` | https://polyhaven.com/a/painted_wooden_cabinet |
| modelo | `vintage_telephone_wall_clock` | https://polyhaven.com/a/vintage_telephone_wall_clock |
| modelo | `steel_frame_shelves_01` | https://polyhaven.com/a/steel_frame_shelves_01 |
| modelo | `cardboard_box_01` | https://polyhaven.com/a/cardboard_box_01 |
| modelo | `CoffeeCart_01` | https://polyhaven.com/a/CoffeeCart_01 |
| modelo | `bar_chair_round_01` | https://polyhaven.com/a/bar_chair_round_01 |
| modelo | `hanging_industrial_lamp` | https://polyhaven.com/a/hanging_industrial_lamp |
| modelo | `street_lamp_01` | https://polyhaven.com/a/street_lamp_01 |
| modelo | `street_lamp_02` | https://polyhaven.com/a/street_lamp_02 |
| modelo | `covered_car` | https://polyhaven.com/a/covered_car |
| modelo | `planter_box_01` | https://polyhaven.com/a/planter_box_01 |
| hdri | `cobblestone_street_night` | https://polyhaven.com/a/cobblestone_street_night |
| hdri | `hotel_room` | https://polyhaven.com/a/hotel_room |
| hdri | `lythwood_lounge` | https://polyhaven.com/a/lythwood_lounge |
| hdri | `comfy_cafe` | https://polyhaven.com/a/comfy_cafe |
| hdri | `phone_shop` | https://polyhaven.com/a/phone_shop |

Para sumar uno: `python3 -I docs/redes/diario/motor/bajar_polyhaven.py docs/redes/diario/motor/reel/assets-cc0 <modelos,separados,por,coma> <hdris,separados>`, agregarlo a `m3d/ambientes.js` y a esta tabla.
