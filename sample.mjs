const positions = [
  [-116.1573000,49.6537000],[-116.1525000,49.6611000],[-116.1419000,49.6595000],
  [-116.1382000,49.6551000],[-116.1434000,49.6504000],[-116.1520000,49.6497000],[-116.1573000,49.6537000]
];
export const sampleProject = {
  id:'bootleg-demo', name:'Bootleg Mountain', sample:true,
  areas:[
    {id:'demo-work',name:'Bootleg cut block',kind:'boundary',polygon:[positions]},
    {id:'demo-completed',name:'West block',kind:'completed',polygon:[[
      positions[0],positions[1],[-116.1494000,49.6606300],[-116.1474000,49.6559000],[-116.1498000,49.6508000],
      [-116.1511000,49.6497730],positions[5],positions[0]
    ]]},
    {id:'demo-inprogress',name:'East block',kind:'inprogress',polygon:[[
      [-116.1489000,49.6584000],[-116.1455000,49.6580000],[-116.1410000,49.6551000],[-116.1444000,49.6535000],[-116.1481000,49.6554000],[-116.1489000,49.6584000]
    ]]},
    {id:'demo-hazard',name:'Steep slope',kind:'hazard',polygon:[[
      [-116.1425500,49.6533000],[-116.1409000,49.6540000],[-116.1404800,49.6529200],[-116.1418400,49.6524100],[-116.1425500,49.6533000]
    ]]}
  ],
  markers:[
    {id:'demo-access',name:'Crew access',kind:'Access roads',point:[-116.1371000,49.6522300]},
    {id:'demo-gear',name:'Equipment cache',kind:'Equipment',point:[-116.1568000,49.6509600]}
  ],
  tracks:[]
};
