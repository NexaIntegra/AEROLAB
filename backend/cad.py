import gmsh,sys
gmsh.initialize()
try:
    gmsh.model.add('import')
    gmsh.model.occ.importShapes(sys.argv[1])
    gmsh.model.occ.synchronize()
    gmsh.option.setNumber('Mesh.Binary',1)
    gmsh.option.setNumber('Mesh.MeshSizeFromCurvature',32)
    gmsh.model.mesh.generate(2)
    gmsh.write(sys.argv[2])
finally:gmsh.finalize()
