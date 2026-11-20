import { HOSPITAL_TIERS, type DistrictOption } from "@/modules/hospital-registry";

export function ProfileFields({ districts, v }: { districts: DistrictOption[]; v?: { name: string; tier: string; districtId: string } }) {
  return (
    <>
      <div className="f-row"><label htmlFor="name">Hospital name</label><input id="name" name="name" type="text" defaultValue={v?.name} required maxLength={200} /></div>
      <div className="f-two">
        <div className="f-row"><label htmlFor="tier">Tier</label>
          <select id="tier" name="tier" defaultValue={v?.tier ?? "DHQ"}>{HOSPITAL_TIERS.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
        <div className="f-row"><label htmlFor="districtId">District</label>
          <select id="districtId" name="districtId" defaultValue={v?.districtId} required>{!v && <option value="">Choose a district</option>}{districts.map((d) => <option key={d.districtId} value={d.districtId}>{d.name}</option>)}</select></div>
      </div>
      <div className="f-row"><label htmlFor="address">Address (optional)</label><input id="address" name="address" type="text" maxLength={200} placeholder={v ? "Leave empty to keep the current address" : "Street, town"} /></div>
    </>
  );
}
