// Prefer registry metadata. A device's own heat is not a room measurement.
export function internalTemperature(client,id){
 const entity=client._entityReg?.[id]||client.hass?.entities?.[id];
 const a=client.states[id]?.attributes;
 if(a?.device_class!=='temperature')return false;
 if(entity?.entity_category||entity?.translation_key==='device_temperature')return true;
 const label=[id,a.friendly_name,entity?.original_name,entity?.translation_key].join(' ');
 if(/device[ _-]?temp|geräte[ _-]?temp|battery|batterie|processor|cpu|internal|chip_temp|system_temp|heatsink|(^|[._ ])(power[ _-]?meter|energy[ _-]?meter|smart[ _-]?plug|relay|pro[ _-]?3em|[a-z]+pro3em|wechselrichter|inverter)/i.test(label))return true;
 if(!entity?.device_id)return false;
 const device=client.hass?.devices?.[entity.device_id]||client.devices?.find(d=>d.id===entity.device_id);
 return /energy meter|power meter|smart plug|inverter|relay|\b3em\b/i.test(device?.model||'');
}
