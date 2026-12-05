"""Synthetic converter tests. Never publish these bytes as real geographic data."""
import unittest
import struct
from build_pilot import REGIONS, geometry, source_query, convert, reduce_node

class TerrainBuilderTests(unittest.TestCase):
    def test_plan(self):
        self.assertEqual(len(REGIONS),10)
        for region in REGIONS:
            m=geometry(*region)
            self.assertGreaterEqual(m["areaKm2"],100)
            self.assertEqual(m["rows"]*m["cols"],49)
            self.assertIn("ETOPO_2022_v1_15s.csv?",source_query(m)[0])

    def test_flat_real_format_fixture(self):
        m=geometry(*REGIONS[0])
        _,(i0,i1,j0,j1)=source_query(m)
        rows=["latitude,longitude,z","degrees_north,degrees_east,m"]
        for i in range(i0,i1+1):
            for j in range(j0,j1+1):
                rows.append(f"{-90+(i+.5)/240:.10f},{(j+.5)/240:.10f},123")
        raw=("\n".join(rows)+"\n").encode()
        meta,data=convert(m,raw)
        self.assertEqual(len(data),147)
        self.assertEqual(meta["minElevationMetres"],123)
        self.assertEqual(meta["maxElevationMetres"],123)
        self.assertEqual(list(struct.iter_unpack("<hB",data)),[(123,0)]*49)
        with self.assertRaises(ValueError): convert(m,("\n".join(rows[:-1])+"\n").encode())

    def test_trend_removed(self):
        lat=10.00208333333333;lon=20.00208333333333
        i0=round((lat+90)*240-.5);j0=round(lon*240-.5)
        p={(i,j):100+3*(i-i0)+5*(j-j0) for i in range(i0-2,i0+3) for j in range(j0-2,j0+3)}
        h,q,rms=reduce_node(p,lat,lon,.025,.025)
        self.assertEqual(h,100)
        self.assertEqual(q,0)
        self.assertLess(rms,1e-6)

if __name__=="__main__": unittest.main()
